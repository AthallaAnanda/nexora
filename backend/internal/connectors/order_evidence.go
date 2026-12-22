package connectors

import (
	"encoding/json"
	"fmt"
)

type MarketplaceOrderEvidence struct {
	OrderID string       `json:"order_id"`
	Status  string       `json:"status"`
	Items   []OrderItem  `json:"items"`
	Returns []ReturnCase `json:"returns"`
}

type OrderItem struct {
	LineID          string `json:"line_id,omitempty"`
	ProductID       string `json:"product_id"`
	VariantID       string `json:"variant_id,omitempty"`
	SKU             string `json:"sku,omitempty"`
	Status          string `json:"status,omitempty"`
	OrderedQuantity int    `json:"ordered_quantity"`
	Gift            *bool  `json:"gift,omitempty"`
	NetQuantity     *int   `json:"net_quantity"`
}

type ReturnCase struct {
	ID           string           `json:"id"`
	Status       string           `json:"status"`
	Type         string           `json:"type,omitempty"`
	PreviousID   string           `json:"previous_id,omitempty"`
	NextID       string           `json:"next_id,omitempty"`
	RefundAmount string           `json:"refund_amount,omitempty"`
	Currency     string           `json:"currency,omitempty"`
	Items        []ReturnCaseItem `json:"items"`
}

type ReturnCaseItem struct {
	OrderLineID       string `json:"order_line_id,omitempty"`
	ProductID         string `json:"product_id,omitempty"`
	VariantID         string `json:"variant_id,omitempty"`
	SKU               string `json:"sku,omitempty"`
	RequestedQuantity *int   `json:"requested_quantity,omitempty"`
}

func MarketplaceEvidence(platform string, orderPayload, returnPayloads []byte) (MarketplaceOrderEvidence, error) {
	result := MarketplaceOrderEvidence{Items: []OrderItem{}, Returns: []ReturnCase{}}
	zero := 0
	if platform == "shopee" {
		var order shopeeOrder
		if err := json.Unmarshal(orderPayload, &order); err != nil {
			return result, err
		}
		result.OrderID, result.Status = order.ID, order.Status
		for _, line := range order.Items {
			item := OrderItem{ProductID: fmt.Sprint(line.ItemID), SKU: line.ModelSKU, OrderedQuantity: line.Quantity}
			if item.SKU == "" {
				item.SKU = line.ItemSKU
			}
			if line.OrderItemID != nil {
				item.LineID = fmt.Sprint(*line.OrderItemID)
			}
			if line.ModelID != nil {
				item.VariantID = fmt.Sprint(*line.ModelID)
			}
			if order.Status == "CANCELLED" {
				item.NetQuantity = &zero
			}
			result.Items = append(result.Items, item)
		}
		var returns []shopeeReturn
		if err := json.Unmarshal(returnPayloads, &returns); err != nil {
			return result, err
		}
		for _, returned := range returns {
			entry := ReturnCase{ID: returned.ID, Status: returned.Status, Type: returned.Type, Currency: returned.Currency, Items: []ReturnCaseItem{}}
			if returned.Refund != nil {
				entry.RefundAmount = returned.Refund.String()
			}
			for _, line := range returned.Items {
				item := ReturnCaseItem{ProductID: fmt.Sprint(line.ItemID), SKU: line.VariationSKU, RequestedQuantity: line.Quantity}
				if item.SKU == "" {
					item.SKU = line.ItemSKU
				}
				if line.ModelID != nil {
					item.VariantID = fmt.Sprint(*line.ModelID)
				}
				entry.Items = append(entry.Items, item)
			}
			result.Returns = append(result.Returns, entry)
		}
		return result, nil
	}

	var order partnerOrder
	if err := json.Unmarshal(orderPayload, &order); err != nil {
		return result, err
	}
	if partnerOrderPlatform(order.Platform) != platform {
		return result, fmt.Errorf("unexpected order channel")
	}
	result.OrderID, result.Status = order.ID, order.Status
	for _, line := range order.Items {
		item := OrderItem{LineID: line.ID, ProductID: line.Product, VariantID: line.SKU, SKU: line.SellerSKU,
			Status: line.Status, OrderedQuantity: 1, Gift: line.Gift}
		if order.Status == "CANCELLED" || line.Status == "CANCELLED" {
			item.NetQuantity = &zero
		}
		result.Items = append(result.Items, item)
	}
	var returns []partnerReturn
	if err := json.Unmarshal(returnPayloads, &returns); err != nil {
		return result, err
	}
	for _, returned := range returns {
		if partnerOrderPlatform(returned.Platform) != platform {
			return result, fmt.Errorf("unexpected return channel")
		}
		entry := ReturnCase{ID: returned.ID, Status: returned.Status, Type: returned.Type, PreviousID: returned.Previous,
			NextID: returned.Next, Items: []ReturnCaseItem{}}
		if returned.Refund != nil {
			entry.RefundAmount, entry.Currency = returned.Refund.Total, returned.Refund.Currency
		}
		for _, item := range returned.Items {
			entry.Items = append(entry.Items, ReturnCaseItem{OrderLineID: item.OrderLine, VariantID: item.SKU})
		}
		result.Returns = append(result.Returns, entry)
	}
	return result, nil
}
