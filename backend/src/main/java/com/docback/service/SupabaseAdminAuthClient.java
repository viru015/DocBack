package com.docback.service;

import com.docback.config.DocBackProperties;
import com.docback.exception.AccountDeletionException;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * Invokes the Supabase Auth Admin API over HTTPS using the backend-only service-role key.
 * Never logs credentials, authorization headers, or raw upstream response payloads.
 */
@Service
public class SupabaseAdminAuthClient implements SupabaseAuthAdminService {

    private static final Logger log = LoggerFactory.getLogger(SupabaseAdminAuthClient.class);

    private final DocBackProperties properties;
    private final HttpClient httpClient;

    public SupabaseAdminAuthClient(DocBackProperties properties) {
        this.properties = properties;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
    }

    @Override
    public void deleteUser(UUID userId) {
        String baseUrl = properties.getSupabase().getUrl();
        String serviceKey = properties.getSupabase().getServiceRoleKey();
        if (baseUrl == null || baseUrl.isBlank() || serviceKey == null || serviceKey.isBlank()) {
            throw new AccountDeletionException(
                    HttpStatus.BAD_GATEWAY,
                    "Account deletion service is not configured on the backend.");
        }

        String adminUrl = baseUrl.replaceAll("/+$", "") + "/auth/v1/admin/users/" + userId;
        HttpRequest request = HttpRequest.newBuilder(URI.create(adminUrl))
                .timeout(Duration.ofSeconds(20))
                .header("apikey", serviceKey)
                .header("Authorization", "Bearer " + serviceKey)
                .DELETE()
                .build();

        HttpResponse<String> response;
        try {
            response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new AccountDeletionException(
                    HttpStatus.BAD_GATEWAY,
                    "Account deletion request was interrupted while contacting the identity service.",
                    ex);
        } catch (IOException ex) {
            throw new AccountDeletionException(
                    HttpStatus.BAD_GATEWAY,
                    "Unable to reach the identity service to complete account deletion.",
                    ex);
        }

        int status = response.statusCode();
        // 404 means the auth identity was already deleted (idempotent retry after partial failure)
        if (status == 200 || status == 204 || status == 404) {
            return;
        }

        log.warn("Supabase Admin delete user failed with HTTP {}", status);
        throw new AccountDeletionException(
                HttpStatus.BAD_GATEWAY,
                "Unable to complete authentication account removal. Please try again.");
    }
}
