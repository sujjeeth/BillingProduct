package com.schoolbilling.auth.api;

import com.schoolbilling.tenant.SchoolAccess;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
class IdentityController {
    private final SchoolAccess access;
    IdentityController(SchoolAccess access) { this.access = access; }

    @GetMapping("/api/v1/me")
    SchoolAccess.Membership me(@AuthenticationPrincipal Jwt token, @RequestHeader("X-School-Id") UUID school) {
        return access.read(UUID.fromString(token.getSubject()), school, member -> member);
    }
}
