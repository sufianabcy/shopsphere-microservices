package com.klef.ms.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

import com.klef.ms.dto.ProductResponse;

@FeignClient(name = "ProductService") //spring application name
public interface ProductClient {
	
	@GetMapping("/product/display/{id}")
	ProductResponse getProductById(@PathVariable("id") Long id);
	
}
