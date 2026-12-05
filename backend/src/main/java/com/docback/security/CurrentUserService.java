package com.docback.security;

import com.docback.exception.BadRequestException;
import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

/**
 * Extracts the authenticated Supabase user UUID exclusively from the validated JWT subject claim.
 * Never trusts client-supplied user IDs.
 */
@Component
public class CurrentUserService {

    public Jwt getCurrentJwt() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof Jwt jwt)) {
            throw new BadRequestException("Authenticated user context is missing");
        }
        return jwt;
    }

    public UUID getCurrentUserId() {
        Jwt jwt = getCurrentJwt();
        try {
            return UUID.fromString(jwt.getSubject());
        } catch (IllegalArgumentException | NullPointerException ex) {
            throw new BadRequestException("Authenticated user subject is not a valid UUID");
        }
    }

    public String getCurrentUserEmail() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof Jwt jwt) {
            Object email = jwt.getClaims().get("email");
            return email != null ? email.toString() : null;
        }
        return null;
    }
}
