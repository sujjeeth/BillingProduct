package com.schoolbilling.shared.web;

import jakarta.servlet.http.*;
import java.io.IOException;
import java.net.URI;
import java.util.Map;
import org.springframework.http.*;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;
import com.schoolbilling.shared.observability.CorrelationFilter;

@Component
public class ApiProblems {
    private final ObjectMapper json;
    public ApiProblems(ObjectMapper json) { this.json = json; }

    public static ProblemDetail problem(HttpStatus status, String code, HttpServletRequest request) {
        var error = ProblemDetail.forStatusAndDetail(status, switch (status) {
            case UNAUTHORIZED -> "A valid access token is required.";
            case FORBIDDEN -> "Access to this resource was denied.";
            case BAD_REQUEST -> "Check the request fields and parameters.";
            case CONFLICT -> "Refresh the resource and retry the change.";
            default -> status.getReasonPhrase() + ".";
        });
        error.setType(URI.create("urn:schoolbilling:problem:" + code));
        error.setTitle(status.getReasonPhrase());
        error.setInstance(URI.create("urn:uuid:" + request.getAttribute(CorrelationFilter.ATTRIBUTE)));
        error.setProperty("code", code);
        error.setProperty("correlationId", request.getAttribute(CorrelationFilter.ATTRIBUTE));
        return error;
    }

    public void write(HttpServletRequest req, HttpServletResponse res, HttpStatus status, String code) throws IOException {
        res.setStatus(status.value());
        res.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        if (status == HttpStatus.UNAUTHORIZED) res.setHeader("WWW-Authenticate", "Bearer");
        json.writeValue(res.getOutputStream(), problem(status, code, req));
    }
}
