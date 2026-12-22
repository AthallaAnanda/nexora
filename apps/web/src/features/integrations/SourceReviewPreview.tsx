import { useState } from 'react';
import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { Badge } from '@/components/ui/Badge';

export function SourceReviewPreview({ workspaceId, profile, directoryKey }: {
  workspaceId: string;
  profile: string;
  directoryKey: QueryKey;
}) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const reviews = useQuery({
    queryKey: [...directoryKey, 'review-preview', profile],
    enabled: open,
    gcTime: 0,
    retry: false,
    refetchInterval: open ? 30_000 : false,
    queryFn: async ({ signal }) => {
      const { data, response } = await apiClient.GET('/api/workspaces/{workspaceId}/source-connections/{profile}/reviews', {
        params: { path: { workspaceId, profile } }, signal,
      });
      if (response.status === 401) client.setQueryData(['auth', 'session'], null);
      if (response.status === 404) return null;
      if (!data) throw new Error('Could not load synced reviews. Close and reopen to retry.');
      return data;
    },
  });
  return (
    <details className="w-full border-t border-separator pt-2 text-sm" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="w-fit cursor-pointer font-medium">Preview synced reviews</summary>
      {open && reviews.isPending && <p role="status" className="mt-2">Loading synced reviews…</p>}
      {open && reviews.isError && <p role="alert" className="mt-2 text-danger-text">{reviews.error.message}</p>}
      {open && !reviews.isError && reviews.data === null && <p role="status" className="mt-2">Synced reviews are unavailable.</p>}
      {open && !reviews.isError && reviews.data?.length === 0 && <p role="status" className="mt-2">No reviews have been synced for this source.</p>}
      {open && !reviews.isError && reviews.data && reviews.data.length > 0 && (
        <ul aria-label="Synced reviews" className="mt-2 divide-y divide-separator">
          {reviews.data.map((review) => (
            <li key={review.id} className="space-y-1 py-2">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="break-all font-medium">Listing {review.listing_id}</span>
                <span className="text-xs text-text-secondary">{new Date(review.published_at).toLocaleString()}</span>
                {review.hidden
                  ? <Badge>Hidden by source</Badge>
                  : <Badge>{review.rating === null ? 'No rating' : `${review.rating} of 5 stars`}</Badge>}
              </div>
              {!review.hidden && review.text && <p className="whitespace-pre-wrap break-words">{review.text}</p>}
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
