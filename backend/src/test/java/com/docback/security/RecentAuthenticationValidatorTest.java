package com.docback.security;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.docback.exception.ForbiddenException;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.Jwt;

class RecentAuthenticationValidatorTest {

    private static final Instant NOW = Instant.ofEpochSecond(1_700_000_000L);
    private static final Clock FIXED_CLOCK = Clock.fixed(NOW, ZoneOffset.UTC);

    private final RecentAuthenticationValidator validator = new RecentAuthenticationValidator(FIXED_CLOCK);

    private Jwt buildJwtWithClaims(Map<String, Object> extraClaims) {
        Jwt.Builder builder = Jwt.withTokenValue("test-token")
                .header("alg", "ES256")
                .subject(UUID.randomUUID().toString())
                .issuedAt(NOW)
                .expiresAt(NOW.plusSeconds(3600));
        extraClaims.forEach(builder::claim);
        return builder.build();
    }

    @Test
    void acceptsFreshPasswordAndOAuthMethodsWithinFiveMinuteWindow() {
        Jwt freshPassword = buildJwtWithClaims(Map.of(
                "amr", List.of(Map.of("method", "password", "timestamp", NOW.minusSeconds(120).getEpochSecond()))));
        Jwt atBoundaryPassword = buildJwtWithClaims(Map.of(
                "amr", List.of(Map.of("method", "password", "timestamp", NOW.minusSeconds(300).getEpochSecond()))));
        Jwt freshOAuth = buildJwtWithClaims(Map.of(
                "amr", List.of(Map.of("method", "oauth", "timestamp", NOW.minusSeconds(45).getEpochSecond()))));
        Jwt slightFutureSkew = buildJwtWithClaims(Map.of(
                "amr", List.of(Map.of("method", "oauth", "timestamp", NOW.plusSeconds(30).getEpochSecond()))));

        assertThatCode(() -> validator.assertRecentlyAuthenticated(freshPassword)).doesNotThrowAnyException();
        assertThatCode(() -> validator.assertRecentlyAuthenticated(atBoundaryPassword)).doesNotThrowAnyException();
        assertThatCode(() -> validator.assertRecentlyAuthenticated(freshOAuth)).doesNotThrowAnyException();
        assertThatCode(() -> validator.assertRecentlyAuthenticated(slightFutureSkew)).doesNotThrowAnyException();
    }

    @Test
    void rejectsStaleAuthenticationEventsAndBackgroundTokenRefresh() {
        Jwt stalePassword = buildJwtWithClaims(Map.of(
                "amr", List.of(Map.of("method", "password", "timestamp", NOW.minusSeconds(301).getEpochSecond()))));
        Jwt backgroundRefreshedSession = buildJwtWithClaims(Map.of(
                "amr", List.of(
                        Map.of("method", "password", "timestamp", NOW.minusSeconds(900).getEpochSecond()),
                        Map.of("method", "token_refresh", "timestamp", NOW.minusSeconds(5).getEpochSecond()))));
        Jwt onlyTokenRefresh = buildJwtWithClaims(Map.of(
                "amr", List.of(Map.of("method", "token_refresh", "timestamp", NOW.getEpochSecond()))));

        assertThatThrownBy(() -> validator.assertRecentlyAuthenticated(stalePassword))
                .isInstanceOf(ForbiddenException.class)
                .hasMessageNotContaining("password");

        assertThatThrownBy(() -> validator.assertRecentlyAuthenticated(backgroundRefreshedSession))
                .isInstanceOf(ForbiddenException.class);

        assertThatThrownBy(() -> validator.assertRecentlyAuthenticated(onlyTokenRefresh))
                .isInstanceOf(ForbiddenException.class);
    }

    @Test
    void rejectsMissingMalformedAndUnsupportedAmrClaims() {
        Jwt missingAmr = buildJwtWithClaims(Map.of());
        Jwt emptyAmr = buildJwtWithClaims(Map.of("amr", List.of()));
        Jwt stringArrayAmr = buildJwtWithClaims(Map.of("amr", List.of("password")));
        Jwt stringTimestamp = buildJwtWithClaims(Map.of(
                "amr", List.of(Map.of("method", "password", "timestamp", String.valueOf(NOW.getEpochSecond())))));
        Jwt booleanTimestamp = buildJwtWithClaims(Map.of(
                "amr", List.of(Map.of("method", "password", "timestamp", true))));
        Jwt zeroTimestamp = buildJwtWithClaims(Map.of(
                "amr", List.of(Map.of("method", "password", "timestamp", 0))));
        Jwt excessiveFutureTimestamp = buildJwtWithClaims(Map.of(
                "amr", List.of(Map.of("method", "oauth", "timestamp", NOW.plusSeconds(3600).getEpochSecond()))));
        Jwt unsupportedOtpMethod = buildJwtWithClaims(Map.of(
                "amr", List.of(Map.of("method", "otp", "timestamp", NOW.getEpochSecond()))));
        Jwt unsupportedAnonymousMethod = buildJwtWithClaims(Map.of(
                "amr", List.of(Map.of("method", "anonymous", "timestamp", NOW.getEpochSecond()))));

        for (Jwt invalid : List.of(
                missingAmr,
                emptyAmr,
                stringArrayAmr,
                stringTimestamp,
                booleanTimestamp,
                zeroTimestamp,
                excessiveFutureTimestamp,
                unsupportedOtpMethod,
                unsupportedAnonymousMethod)) {
            assertThatThrownBy(() -> validator.assertRecentlyAuthenticated(invalid))
                    .isInstanceOf(ForbiddenException.class);
        }
    }
}
