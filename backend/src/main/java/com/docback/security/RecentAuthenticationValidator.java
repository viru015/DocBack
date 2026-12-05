package com.docback.security;

import com.docback.exception.ForbiddenException;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.OptionalLong;
import java.util.Set;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;

/**
 * Verifies that the authenticated Supabase JWT contains a recent interactive
 * authentication event ({@code password} or {@code oauth}) in its {@code amr} claim
 * within {@link #MAX_REAUTH_AGE}. Background {@code token_refresh} events never
 * satisfy recent interactive reauthentication.
 */
@Service
public class RecentAuthenticationValidator {

    public static final Duration MAX_REAUTH_AGE = Duration.ofMinutes(5);
    public static final Duration MAX_FUTURE_SKEW = Duration.ofSeconds(60);

    private static final Set<String> INTERACTIVE_METHODS = Set.of("password", "oauth");
    private static final String REAUTH_REQUIRED_MESSAGE =
            "Recent interactive authentication is required before deleting your account. Please reauthenticate and try again.";

    private final Clock clock;

    @Autowired
    public RecentAuthenticationValidator() {
        this(Clock.systemUTC());
    }

    public RecentAuthenticationValidator(Clock clock) {
        this.clock = clock;
    }

    public void assertRecentlyAuthenticated(Jwt jwt) {
        if (jwt == null) {
            throw new ForbiddenException(REAUTH_REQUIRED_MESSAGE);
        }

        Object rawAmr = jwt.getClaims().get("amr");
        if (!(rawAmr instanceof List<?> entries) || entries.isEmpty()) {
            throw new ForbiddenException(REAUTH_REQUIRED_MESSAGE);
        }

        long nowSeconds = Instant.now(clock).getEpochSecond();
        long maxAgeSeconds = MAX_REAUTH_AGE.toSeconds();
        long maxFutureSkewSeconds = MAX_FUTURE_SKEW.toSeconds();

        for (Object entryObj : entries) {
            if (!(entryObj instanceof Map<?, ?> entry)) {
                continue;
            }
            Object rawMethod = entry.get("method");
            if (!(rawMethod instanceof String method) || !INTERACTIVE_METHODS.contains(method)) {
                continue;
            }

            OptionalLong timestampOpt = extractEpochSeconds(entry.get("timestamp"));
            if (timestampOpt.isEmpty()) {
                continue;
            }

            long authSeconds = timestampOpt.getAsLong();
            if (authSeconds <= 0) {
                continue;
            }
            if (authSeconds > nowSeconds + maxFutureSkewSeconds) {
                continue;
            }
            if (nowSeconds - authSeconds <= maxAgeSeconds) {
                return;
            }
        }

        throw new ForbiddenException(REAUTH_REQUIRED_MESSAGE);
    }

    private OptionalLong extractEpochSeconds(Object rawTimestamp) {
        if (rawTimestamp == null || rawTimestamp instanceof Boolean) {
            return OptionalLong.empty();
        }
        if (rawTimestamp instanceof Long || rawTimestamp instanceof Integer || rawTimestamp instanceof BigInteger) {
            return OptionalLong.of(((Number) rawTimestamp).longValue());
        }
        if (rawTimestamp instanceof BigDecimal bd) {
            if (bd.scale() > 0 && bd.stripTrailingZeros().scale() > 0) {
                return OptionalLong.empty();
            }
            try {
                return OptionalLong.of(bd.longValueExact());
            } catch (ArithmeticException ex) {
                return OptionalLong.empty();
            }
        }
        if (rawTimestamp instanceof Double || rawTimestamp instanceof Float) {
            double value = ((Number) rawTimestamp).doubleValue();
            if (!Double.isFinite(value) || value <= 0 || value > Long.MAX_VALUE) {
                return OptionalLong.empty();
            }
            return OptionalLong.of((long) Math.floor(value));
        }
        return OptionalLong.empty();
    }
}
