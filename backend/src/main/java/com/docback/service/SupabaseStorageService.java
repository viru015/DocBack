package com.docback.service;

import com.docback.config.DocBackProperties;
import com.docback.exception.StorageException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.Map;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Communicates with private Supabase Storage buckets over HTTP using the backend-only service-role key.
 * Never logs credentials or signed download URLs.
 */
@Service
public class SupabaseStorageService implements StreamingStorageService {

    private static final Logger log = LoggerFactory.getLogger(SupabaseStorageService.class);

    private final DocBackProperties properties;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    public SupabaseStorageService(DocBackProperties properties, ObjectMapper objectMapper) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
    }

    @Override
    public void uploadObject(String bucket, String objectPath, String contentType, byte[] data) {
        ensureConfigured();
        String url = baseStorageUrl() + "/object/" + encodePathSegment(bucket) + "/" + encodeObjectPath(objectPath);
        HttpRequest request = HttpRequest.newBuilder(URI.create(url))
                .timeout(Duration.ofSeconds(30))
                .header("apikey", serviceRoleKey())
                .header("Authorization", "Bearer " + serviceRoleKey())
                .header("Content-Type", contentType)
                .header("x-upsert", "false")
                .POST(HttpRequest.BodyPublishers.ofByteArray(data))
                .build();

        HttpResponse<String> response = send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            log.warn("Storage upload failed for bucket '{}' with HTTP {}", bucket, response.statusCode());
            throw new StorageException("Failed to store object in private storage.");
        }
    }

    @Override
    public byte[] downloadObject(String bucket, String objectPath) {
        ensureConfigured();
        String url = baseStorageUrl() + "/object/" + encodePathSegment(bucket) + "/" + encodeObjectPath(objectPath);
        HttpRequest request = HttpRequest.newBuilder(URI.create(url))
                .timeout(Duration.ofSeconds(30))
                .header("apikey", serviceRoleKey())
                .header("Authorization", "Bearer " + serviceRoleKey())
                .GET()
                .build();

        HttpResponse<byte[]> response = send(request, HttpResponse.BodyHandlers.ofByteArray());
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            log.warn("Storage download failed for bucket '{}' with HTTP {}", bucket, response.statusCode());
            throw new StorageException("Failed to retrieve object from private storage.");
        }
        return response.body();
    }

    @Override
    public void uploadFile(String bucket, String objectPath, String contentType, Path sourceFile) {
        ensureConfigured();
        String url = baseStorageUrl() + "/object/" + encodePathSegment(bucket) + "/" + encodeObjectPath(objectPath);
        try {
            HttpRequest request = HttpRequest.newBuilder(URI.create(url))
                    .timeout(Duration.ofSeconds(120))
                    .header("apikey", serviceRoleKey())
                    .header("Authorization", "Bearer " + serviceRoleKey())
                    .header("Content-Type", contentType)
                    .header("x-upsert", "false")
                    .POST(HttpRequest.BodyPublishers.ofFile(sourceFile))
                    .build();

            HttpResponse<String> response = send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.warn("Streaming storage upload failed for bucket '{}' with HTTP {}", bucket, response.statusCode());
                throw new StorageException("Failed to stream object to private storage.");
            }
        } catch (IOException ex) {
            throw new StorageException("Unable to read temporary file for storage upload.", ex);
        }
    }

    @Override
    public void downloadObjectToFile(String bucket, String objectPath, Path targetFile, long maxBytes) {
        ensureConfigured();
        String url = baseStorageUrl() + "/object/" + encodePathSegment(bucket) + "/" + encodeObjectPath(objectPath);
        HttpRequest request = HttpRequest.newBuilder(URI.create(url))
                .timeout(Duration.ofSeconds(120))
                .header("apikey", serviceRoleKey())
                .header("Authorization", "Bearer " + serviceRoleKey())
                .GET()
                .build();

        HttpResponse<InputStream> response = send(request, HttpResponse.BodyHandlers.ofInputStream());
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            try (InputStream ignored = response.body()) {
                log.warn("Streaming storage download failed for bucket '{}' with HTTP {}", bucket, response.statusCode());
            } catch (IOException ignored) {
                // ignore
            }
            throw new StorageException("Failed to retrieve object from private storage.");
        }

        try (InputStream in = response.body();
             OutputStream out = Files.newOutputStream(targetFile)) {
            byte[] buffer = new byte[8192];
            long total = 0L;
            int read;
            while ((read = in.read(buffer)) != -1) {
                total += read;
                if (total > maxBytes) {
                    throw new com.docback.exception.BadRequestException(
                            "Stored object exceeds allowed maximum size.");
                }
                out.write(buffer, 0, read);
            }
        } catch (IOException ex) {
            throw new StorageException("Failed while streaming object from private storage.", ex);
        }
    }

    @Override
    public SignedUrlResult createSignedDownloadUrl(String bucket, String objectPath, int expiresInSeconds) {
        ensureConfigured();
        String url = baseStorageUrl() + "/object/sign/" + encodePathSegment(bucket) + "/" + encodeObjectPath(objectPath);
        try {
            String payload = objectMapper.writeValueAsString(Map.of("expiresIn", expiresInSeconds));
            HttpRequest request = HttpRequest.newBuilder(URI.create(url))
                    .timeout(Duration.ofSeconds(15))
                    .header("apikey", serviceRoleKey())
                    .header("Authorization", "Bearer " + serviceRoleKey())
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(payload))
                    .build();

            HttpResponse<String> response = send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.warn("Signed URL creation failed for bucket '{}' with HTTP {}", bucket, response.statusCode());
                throw new StorageException("Failed to generate private download link.");
            }
            JsonNode node = objectMapper.readTree(response.body());
            String signedPath = node.path("signedURL").asText("");
            if (signedPath.isBlank()) {
                throw new StorageException("Private storage returned an invalid signed URL payload.");
            }
            String fullSignedUrl = signedPath.startsWith("http")
                    ? signedPath
                    : baseStorageUrl() + (signedPath.startsWith("/") ? signedPath : "/" + signedPath);
            OffsetDateTime expiresAt = OffsetDateTime.now(ZoneOffset.UTC).plusSeconds(expiresInSeconds);
            return new SignedUrlResult(fullSignedUrl, expiresAt);
        } catch (IOException ex) {
            throw new StorageException("Failed to parse private download response.", ex);
        }
    }

    @Override
    public void deleteObject(String bucket, String objectPath) {
        ensureConfigured();
        String url = baseStorageUrl() + "/object/" + encodePathSegment(bucket) + "/" + encodeObjectPath(objectPath);
        HttpRequest request = HttpRequest.newBuilder(URI.create(url))
                .timeout(Duration.ofSeconds(15))
                .header("apikey", serviceRoleKey())
                .header("Authorization", "Bearer " + serviceRoleKey())
                .DELETE()
                .build();

        HttpResponse<String> response = send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() != 200 && response.statusCode() != 204 && response.statusCode() != 404) {
            log.warn("Storage delete failed for bucket '{}' with HTTP {}", bucket, response.statusCode());
            throw new StorageException("Failed to delete object from private storage.");
        }
    }

    private <T> HttpResponse<T> send(HttpRequest request, HttpResponse.BodyHandler<T> handler) {
        try {
            return httpClient.send(request, handler);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new StorageException("Storage request was interrupted.", ex);
        } catch (IOException ex) {
            throw new StorageException("Unable to reach private storage service.", ex);
        }
    }

    private void ensureConfigured() {
        String base = properties.getSupabase().getUrl();
        String key = serviceRoleKey();
        if (base == null || base.isBlank() || key == null || key.isBlank()) {
            throw new StorageException(
                    "Private storage is not configured on the backend (SUPABASE_SERVICE_ROLE_KEY missing).");
        }
    }

    private String baseStorageUrl() {
        String base = properties.getSupabase().getUrl().replaceAll("/+$", "");
        return base + "/storage/v1";
    }

    private String serviceRoleKey() {
        return properties.getSupabase().getServiceRoleKey();
    }

    private String encodeObjectPath(String objectPath) {
        return Arrays.stream(objectPath.split("/"))
                .filter(seg -> !seg.isBlank())
                .map(this::encodePathSegment)
                .collect(Collectors.joining("/"));
    }

    private String encodePathSegment(String segment) {
        return URLEncoder.encode(segment, StandardCharsets.UTF_8).replace("+", "%20");
    }
}
