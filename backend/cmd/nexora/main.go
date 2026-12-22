package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"
	"github.com/riverqueue/river/riverdriver/riverpgxv5"
	"github.com/riverqueue/river/rivermigrate"
	"go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp"

	"nexora/internal/analysis"
	"nexora/internal/billing"
	"nexora/internal/billing/doku"
	"nexora/internal/connectors"
	"nexora/internal/discovery"
	"nexora/internal/identity"
	"nexora/internal/ingestion"
	"nexora/internal/monitoring"
	"nexora/internal/platform"
	"nexora/internal/platform/platformdb"
	"nexora/internal/reminders"
	"nexora/internal/reporting"
	"nexora/internal/tenantjobs"
)

const probeQueue = "platform"

type probeArgs struct{}

func (probeArgs) Kind() string { return "platform_probe" }

type probeWorker struct {
	river.WorkerDefaults[probeArgs]
	queries *platformdb.Queries
}

func (w *probeWorker) Work(ctx context.Context, job *river.Job[probeArgs]) error {
	return w.queries.RecordSystemJobEvent(ctx, platformdb.RecordSystemJobEventParams{
		EventType: job.Kind,
		JobID:     job.ID,
	})
}

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stderr, nil))
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx, os.Args[1:], logger); err != nil {
		logger.Error("nexora stopped", "error", err)
		os.Exit(1)
	}
}

func run(ctx context.Context, args []string, logger *slog.Logger) error {
	if len(args) != 1 {
		return errors.New("usage: nexora api|worker|migrate|probe|publish-billing-offer|inspect-billing-invoice|verify-billing-payment")
	}
	switch args[0] {
	case "api", "worker", "migrate", "probe", "publish-billing-offer", "inspect-billing-invoice", "verify-billing-payment":
	default:
		return fmt.Errorf("unknown command %q", args[0])
	}
	databaseURL := os.Getenv("DATABASE_URL")
	if databaseURL == "" {
		return errors.New("DATABASE_URL is required")
	}
	config, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return errors.New("invalid DATABASE_URL")
	}
	pool, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		return errors.New("could not initialize database pool")
	}
	defer pool.Close()

	driver := riverpgxv5.New(pool)
	switch args[0] {
	case "api":
		return serveAPI(ctx, pool, logger)
	case "publish-billing-offer":
		return publishBillingOffer(ctx, pool)
	case "inspect-billing-invoice", "verify-billing-payment":
		return billingVerification(ctx, pool, args[0] == "inspect-billing-invoice")
	case "migrate":
		migrator, err := rivermigrate.New(driver, &rivermigrate.Config{Logger: logger})
		if err != nil {
			return err
		}
		if _, err := migrator.Migrate(ctx, rivermigrate.DirectionUp, nil); err != nil {
			return err
		}
		return platform.Migrate(ctx, pool)
	case "probe":
		client, err := river.NewClient(driver, &river.Config{Logger: logger})
		if err != nil {
			return err
		}
		tx, err := pool.Begin(ctx)
		if err != nil {
			return err
		}
		defer tx.Rollback(ctx)

		result, err := client.InsertTx(ctx, tx, probeArgs{}, &river.InsertOpts{Queue: probeQueue})
		if err != nil {
			return err
		}
		if err := platformdb.New(tx).RecordSystemJobEvent(ctx, platformdb.RecordSystemJobEventParams{
			EventType: "platform_probe_queued",
			JobID:     result.Job.ID,
		}); err != nil {
			return err
		}
		if err := tx.Commit(ctx); err != nil {
			return err
		}
		fmt.Println(result.Job.ID)
		return nil
	default:
		monitorSMTP, err := monitorSMTPFromEnv()
		if err != nil {
			return err
		}
		dokuClient, err := dokuSandboxFromEnv()
		if err != nil {
			return err
		}
		var dokuGateway billing.Gateway
		if dokuClient != nil {
			dokuGateway = dokuClient
		}
		workers := river.NewWorkers()
		river.AddWorker(workers, &probeWorker{queries: platformdb.New(pool)})
		river.AddWorker(workers, &tenantjobs.ProbeWorker{Pool: pool})
		river.AddWorker(workers, &analysis.Worker{Pool: pool})
		river.AddWorker(workers, &reporting.ExportWorker{Pool: pool})
		river.AddWorker(workers, &billing.CheckoutWorker{Pool: pool, Gateway: dokuGateway})
		river.AddWorker(workers, &billing.PaymentCheckWorker{Pool: pool, Gateway: dokuGateway})
		river.AddWorker(workers, &reminders.Worker{Pool: pool})
		river.AddWorker(workers, monitoring.NewEmailWorker(pool, monitorSMTP))
		river.AddWorker(workers, &analysis.ClassificationWorker{Pool: pool, Classifier: classificationProvider()})
		river.AddWorker(workers, &discovery.EmbeddingWorker{Pool: pool, Embedder: discoveryEmbedder()})
		queues := map[string]river.QueueConfig{
			analysis.Queue:               {MaxWorkers: 2},
			reporting.ExportQueue:        {MaxWorkers: 1},
			billing.PaymentQueue:         {MaxWorkers: 2},
			reminders.Queue:              {MaxWorkers: 1},
			monitoring.Queue:             {MaxWorkers: 1},
			monitoring.EmailQueue:        {MaxWorkers: 2},
			analysis.ClassificationQueue: {MaxWorkers: 1},
			discovery.EmbeddingQueue:     {MaxWorkers: 1},
			probeQueue:                   {MaxWorkers: 1},
			tenantjobs.ProbeQueue:        {MaxWorkers: 1},
		}
		uploads, err := salesUploadStorage()
		if err != nil {
			return err
		}
		if uploads != nil {
			river.AddWorker(workers, &ingestion.SalesValidationWorker{Pool: pool, Uploads: uploads})
			queues[ingestion.SalesValidationQueue] = river.QueueConfig{MaxWorkers: 2}
		}
		registry, err := connectors.LoadRegistry(os.Getenv("SOURCE_CONNECTOR_PROFILES"))
		if err != nil {
			return err
		}
		river.AddWorker(workers, &connectors.Worker{Pool: pool, Registry: registry})
		queues[connectors.Queue] = river.QueueConfig{MaxWorkers: 2}
		inserter, err := river.NewClient(driver, &river.Config{Logger: logger})
		if err != nil {
			return err
		}
		river.AddWorker(workers, &monitoring.SweepWorker{Pool: pool, Jobs: inserter})
		river.AddWorker(workers, &monitoring.CheckWorker{Pool: pool, Jobs: inserter, Sources: registry, EmailEnabled: monitorSMTP != nil})
		riverConfig := &river.Config{Logger: logger, Queues: queues, Workers: workers, PeriodicJobs: []*river.PeriodicJob{
			river.NewPeriodicJob(river.PeriodicInterval(time.Minute),
				func() (river.JobArgs, *river.InsertOpts) { return monitoring.SweepArgs{}, nil },
				&river.PeriodicJobOpts{RunOnStart: true}),
			river.NewPeriodicJob(river.PeriodicInterval(5*time.Minute),
				func() (river.JobArgs, *river.InsertOpts) { return reminders.SweepArgs{}, nil },
				&river.PeriodicJobOpts{RunOnStart: true}),
		}}
		if registry.HasSchedule() {
			river.AddWorker(workers, &connectors.Scheduler{Pool: pool, Registry: registry, Jobs: inserter})
			riverConfig.PeriodicJobs = append(riverConfig.PeriodicJobs, river.NewPeriodicJob(
				river.PeriodicInterval(time.Minute),
				func() (river.JobArgs, *river.InsertOpts) { return connectors.ScheduleArgs{}, nil },
				&river.PeriodicJobOpts{RunOnStart: true},
			))
		}
		client, err := river.NewClient(driver, riverConfig)
		if err != nil {
			return err
		}
		if err := client.Start(ctx); err != nil {
			return err
		}
		<-ctx.Done()
		shutdown, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		return client.StopAndCancel(shutdown)
	}
}

func serveAPI(ctx context.Context, pool *pgxpool.Pool, logger *slog.Logger) error {
	addr := os.Getenv("HTTP_ADDR")
	if addr == "" {
		addr = "127.0.0.1:8080"
	}
	provider, closeTracer, err := platform.Tracing(ctx)
	if err != nil {
		return fmt.Errorf("configure tracing: %w", err)
	}
	defer func() {
		shutdown, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if err := closeTracer(shutdown); err != nil {
			logger.Warn("tracing shutdown failed", "error", err)
		}
	}()
	router := platform.HealthRouter(pool.Ping)
	router.Get("/api/pricing", billing.PricingHandler(pool))
	if issuer := os.Getenv("OIDC_ISSUER"); issuer != "" {
		monitorSMTP, err := monitorSMTPFromEnv()
		if err != nil {
			return err
		}
		uploads, err := salesUploadStorage()
		if err != nil {
			return err
		}
		jobs, err := river.NewClient(riverpgxv5.New(pool), &river.Config{Logger: logger})
		if err != nil {
			return err
		}
		dokuClient, err := dokuSandboxFromEnv()
		if err != nil {
			return err
		}
		if dokuClient != nil {
			router.Post(doku.NotificationPath, billing.DOKUWebhook(pool, jobs, dokuClient))
		}
		registry, err := connectors.LoadRegistry(os.Getenv("SOURCE_CONNECTOR_PROFILES"))
		if err != nil {
			return err
		}
		discover, cancel := context.WithTimeout(ctx, 10*time.Second)
		auth, err := identity.New(discover, pool, identity.Config{
			Issuer: issuer, ClientID: os.Getenv("OIDC_CLIENT_ID"),
			ClientSecret: os.Getenv("OIDC_CLIENT_SECRET"), PublicOrigin: os.Getenv("PUBLIC_ORIGIN"),
			SalesUploads: uploads, Jobs: jobs, Sources: registry,
			AskRouter:           analysis.NewAskRouter(os.Getenv("OPENAI_API_KEY"), os.Getenv("OPENAI_ASK_AI_MODEL")),
			Classifier:          classificationProvider(),
			DiscoveryEmbedder:   discoveryEmbedder(),
			MonitorEmailEnabled: monitorSMTP != nil,
			DOKUEnabled:         dokuClient != nil,
		})
		cancel()
		if err != nil {
			return fmt.Errorf("initialize OIDC: %w", err)
		}
		router.Mount("/api/auth", auth.Routes())
		router.Mount("/api/workspaces", auth.WorkspaceRoutes())
	}
	server := &http.Server{
		Addr:              addr,
		Handler:           otelhttp.NewHandler(router, "nexora.http", otelhttp.WithTracerProvider(provider)),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	done := make(chan error, 1)
	go func() {
		logger.Info("api starting", "address", addr)
		done <- server.ListenAndServe()
	}()
	select {
	case err := <-done:
		return err
	case <-ctx.Done():
		shutdown, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		return server.Shutdown(shutdown)
	}
}

func salesUploadStorage() (*ingestion.UploadSigner, error) {
	endpoint := os.Getenv("S3_ENDPOINT")
	if endpoint == "" {
		return nil, nil
	}
	uploads, err := ingestion.NewUploadSigner(ingestion.UploadSignerConfig{
		Endpoint: endpoint, Region: os.Getenv("S3_REGION"), Bucket: os.Getenv("S3_IMPORT_BUCKET"),
		AccessKey: os.Getenv("S3_ACCESS_KEY"), SecretKey: os.Getenv("S3_SECRET_KEY"),
	})
	if err != nil {
		return nil, fmt.Errorf("initialize sales import storage: %w", err)
	}
	return uploads, nil
}

func classificationProvider() *analysis.Classifier {
	return analysis.NewClassifier(os.Getenv("OPENAI_API_KEY"), os.Getenv("OPENAI_CLASSIFICATION_MODEL"))
}

func discoveryEmbedder() *discovery.Embedder {
	return discovery.NewEmbedder(os.Getenv("OPENAI_API_KEY"), os.Getenv("OPENAI_DISCOVERY_EMBEDDING_MODEL"))
}
