package com.docback.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.docback.config.DocBackProperties;
import com.docback.exception.AccountDeletionException;
import com.sun.net.httpserver.HttpServer;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

class SupabaseAdminAuthClientTest {

    private static final String TEST_SERVICE_KEY = "test-service-role-secret-value";

    private HttpServer server;
    private AtomicInteger responseStatus;
    private AtomicReference<String> responseBody;
    private AtomicReference<String> seenMethod;
    private AtomicReference<String> seenPath;
    private AtomicReference<String> seenApiKey;
    private AtomicReference<String> seenAuthHeader;
    private SupabaseAdminAuthClient client;

    @BeforeEach
    void setUp() throws Exception {
        responseStatus = new AtomicInteger(204);
        responseBody = new AtomicReference<>("");
        seenMethod = new AtomicReference<>();
        seenPath = new AtomicReference<>();
        seenApiKey = new AtomicReference<>();
        seenAuthHeader = new AtomicReference<>();

        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/auth/v1/admin/users/", exchange -> {
            seenMethod.set(exchange.getRequestMethod());
            seenPath.set(exchange.getRequestURI().getPath());
            seenApiKey.set(exchange.getRequestHeaders().getFirst("apikey"));
            seenAuthHeader.set(exchange.getRequestHeaders().getFirst("Authorization"));

            byte[] body = responseBody.get().getBytes(StandardCharsets.UTF_8);
            int status = responseStatus.get();
            if (status == 204 || body.length == 0) {
                exchange.sendResponseHeaders(status, -1);
            } else {
                exchange.sendResponseHeaders(status, body.length);
                try (OutputStream os = exchange.getResponseBody()) {
                    os.write(body);
                }
            }
            exchange.close();
        });
        server.start();

        DocBackProperties props = new DocBackProperties();
        props.getSupabase().setUrl("http://127.0.0.1:" + server.getAddress().getPort());
        props.getSupabase().setServiceRoleKey(TEST_SERVICE_KEY);
        client = new SupabaseAdminAuthClient(props);
    }

    @AfterEach
    void tearDown() {
        if (server != null) {
            server.stop(0);
        }
    }

    @Test
    void sendsServiceRoleDeleteRequestAndAccepts204And404Idempotently() {
        UUID userId = UUID.randomUUID();
        client.deleteUser(userId);

        assertThat(seenMethod.get()).isEqualTo("DELETE");
        assertThat(seenPath.get()).isEqualTo("/auth/v1/admin/users/" + userId);
        assertThat(seenApiKey.get()).isEqualTo(TEST_SERVICE_KEY);
        assertThat(seenAuthHeader.get()).isEqualTo("Bearer " + TEST_SERVICE_KEY);

        // 404 retry after user already removed succeeds cleanly
        responseStatus.set(404);
        responseBody.set("{\"msg\":\"User not found\"}");
        client.deleteUser(userId);
    }

    @Test
    void throwsSanitizedExceptionWithoutLeakingSecretsOrUpstreamDetailsOnFailure() {
        UUID userId = UUID.randomUUID();
        responseStatus.set(500);
        responseBody.set("internal db connection string postgresql://secret-host/db");

        assertThatThrownBy(() -> client.deleteUser(userId))
                .isInstanceOf(AccountDeletionException.class)
                .satisfies(ex -> {
                    AccountDeletionException ade = (AccountDeletionException) ex;
                    assertThat(ade.getStatus()).isEqualTo(HttpStatus.BAD_GATEWAY);
                    assertThat(ade.getMessage())
                            .doesNotContain(TEST_SERVICE_KEY)
                            .doesNotContain("postgresql://secret-host");
                });
    }
}
