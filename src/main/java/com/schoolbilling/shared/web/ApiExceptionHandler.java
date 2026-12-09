package com.schoolbilling.shared.web;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.*;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;

@RestControllerAdvice
final class ApiExceptionHandler {
    @ExceptionHandler(Exception.class)
    ResponseEntity<ProblemDetail> handle(Exception failure, HttpServletRequest request) {
        HttpStatus status = switch (failure) {
            case AccessDeniedException ignored -> HttpStatus.FORBIDDEN;
            case org.springframework.dao.OptimisticLockingFailureException ignored -> HttpStatus.CONFLICT;
            case ErrorResponse error -> HttpStatus.valueOf(error.getStatusCode().value());
            case org.springframework.beans.TypeMismatchException ignored -> HttpStatus.BAD_REQUEST;
            case org.springframework.http.converter.HttpMessageNotReadableException ignored -> HttpStatus.BAD_REQUEST;
            default -> HttpStatus.INTERNAL_SERVER_ERROR;
        };
        var problem = ApiProblems.problem(status, status.name(), request);
        if (status.is5xxServerError()) {
            org.slf4j.LoggerFactory.getLogger(ApiExceptionHandler.class)
                    .error("Request failed ({})", failure.getClass().getSimpleName());
        }
        if (failure instanceof MethodArgumentNotValidException invalid) {
            problem.setProperty("fields", invalid.getFieldErrors().stream()
                    .map(e -> e.getField()).distinct().sorted().toList());
        }
        return ResponseEntity.status(status).contentType(MediaType.APPLICATION_PROBLEM_JSON).body(problem);
    }
}
