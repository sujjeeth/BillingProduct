package com.schoolbilling.shared.observability;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.util.UUID;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.slf4j.MDC;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class CorrelationFilter extends OncePerRequestFilter {
    public static final String ATTRIBUTE = "correlationId";
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        UUID id = UUID.randomUUID();
        req.setAttribute(ATTRIBUTE, id);
        res.setHeader("X-Correlation-ID", id.toString());
        try (var ignored = MDC.putCloseable(ATTRIBUTE, id.toString())) {
            chain.doFilter(req, res);
        }
    }
}
