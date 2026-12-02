package com.klef.ms.dto;

import lombok.Builder;
import lombok.Data;

@Data
@Builder
public class OrderResponse 
{
    private Long id;
    private Long userId;
    private Long productId;
    private Integer quantity;
    private Double totalAmount;
}
