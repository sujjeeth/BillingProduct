package com.schoolbilling.settings.api;

import com.schoolbilling.settings.SchoolSettings;
import com.schoolbilling.shared.observability.CorrelationFilter;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/schools/{school}")
class SettingsController {
    private final SchoolSettings service;
    SettingsController(SchoolSettings service) { this.service = service; }

    record Change(@NotBlank @Size(max=120) String displayName, @NotNull @PositiveOrZero Long version) {}

    @GetMapping("/settings")
    SchoolSettings.View settings(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID school) {
        return service.get(UUID.fromString(jwt.getSubject()),school);
    }

    @PutMapping("/settings")
    SchoolSettings.View update(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID school, @Valid @RequestBody Change body,
            @RequestAttribute(CorrelationFilter.ATTRIBUTE) UUID correlation) {
        return service.update(UUID.fromString(jwt.getSubject()),school,body.displayName(),body.version(),correlation);
    }

    @GetMapping("/academic-years")
    List<SchoolSettings.Year> years(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID school,
            @RequestParam(defaultValue="0") @Min(0) @Max(10000) int page,
            @RequestParam(defaultValue="25") @Min(1) @Max(100) int size) {
        return service.years(UUID.fromString(jwt.getSubject()),school,page,size);
    }

    @GetMapping("/classes")
    List<SchoolSettings.SchoolClass> classes(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID school,
            @RequestParam(defaultValue="0") @Min(0) @Max(10000) int page,
            @RequestParam(defaultValue="25") @Min(1) @Max(100) int size) {
        return service.classes(UUID.fromString(jwt.getSubject()),school,page,size);
    }

    @GetMapping("/classes/{classId}/sections")
    List<SchoolSettings.Section> sections(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID school, @PathVariable UUID classId,
            @RequestParam(defaultValue="0") @Min(0) @Max(10000) int page,
            @RequestParam(defaultValue="25") @Min(1) @Max(100) int size) {
        return service.sections(UUID.fromString(jwt.getSubject()),school,classId,page,size);
    }
}
