package com.docback.security;

import com.docback.config.DocBackProperties;
import com.docback.exception.ApiErrorResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Lightweight fixed-window rate limiter for API routes, applying tighter quotas
 * to file upload/download and backup/restore operations than general reads.
 * For multi-replica deployments, back this boundary with Redis/API Gateway rate limiting.
 */
@Component
public class SecurityRateLimitFilter extends OncePerRequestFilter {

    private static final long WINDOW_MILLIS = 60_000L;

    private final DocBackProperties properties;
    private final ObjectMapper objectMapper;
    private final ConcurrentHashMap<String, WindowCounter> windows = new ConcurrentHashMap<>();

    public SecurityRateLimitFilter(DocBackProperties properties, ObjectMapper objectMapper) {
        this.properties = properties;
        this.objectMapper = objectMapper;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        if (!properties.getRateLimit().isEnabled()) {
            return true;
        }
        String path = request.getRequestURI();
        return path == null
                || !path.startsWith("/api/")
                || "/api/health".equals(path)
                || path.startsWith("/api/health/");
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        String path = request.getRequestURI();
        String method = request.getMethod();
        boolean isFileSensitive = isFileOrBackupOperation(method, path);
        int limit = isFileSensitive
                ? Math.max(1, properties.getRateLimit().getFileRequestsPerMinute())
                : Math.max(1, properties.getRateLimit().getGeneralRequestsPerMinute());

        String actorKey = resolveActorKey(request);
        String bucketKey = actorKey + ":" + (isFileSensitive ? "file" : "general");

        long now = System.currentTimeMillis();
        WindowCounter counter = windows.compute(bucketKey, (k, existing) -> {
            if (existing == null || now - existing.windowStartMs >= WINDOW_MILLIS) {
                return new WindowCounter(now, 1);
            }
            return new WindowCounter(existing.windowStartMs, existing.count + 1);
        });

        // Bound in-memory map growth under high cardinality
        if (windows.size() > 10_000) {
            windows.entrySet().removeIf(entry -> now - entry.getValue().windowStartMs >= WINDOW_MILLIS);
        }

        if (counter.count > limit) {
            long retryAfterSeconds = Math.max(1L, ((counter.windowStartMs + WINDOW_MILLIS) - now) / 1000L);
            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setHeader("Retry-After", String.valueOf(retryAfterSeconds));

            ApiErrorResponse error = new ApiErrorResponse(
                    OffsetDateTime.now(ZoneOffset.UTC),
                    HttpStatus.TOO_MANY_REQUESTS.value(),
                    HttpStatus.TOO_MANY_REQUESTS.getReasonPhrase(),
                    "Too many requests. Please wait before trying again.",
                    path,
                    Map.of());
            objectMapper.writeValue(response.getWriter(), error);
            return;
        }

        filterChain.doFilter(request, response);
    }

    private boolean isFileOrBackupOperation(String method, String path) {
        if (!"POST".equalsIgnoreCase(method)) {
            return false;
        }
        return "/api/documents".equals(path)
                || path.startsWith("/api/backups")
                || (path.startsWith("/api/documents/") && path.endsWith("/download"));
    }

    private String resolveActorKey(HttpServletRequest request) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof Jwt jwt && jwt.getSubject() != null) {
            return "user:" + jwt.getSubject();
        }
        String remoteAddr = request.getRemoteAddr();
        return "ip:" + (remoteAddr != null ? remoteAddr : "unknown");
    }

    private record WindowCounter(long windowStartMs, int count) {
    }
}
