package com.docback.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "docback")
public class DocBackProperties {

    private final Cors cors = new Cors();
    private final Supabase supabase = new Supabase();
    private final Upload upload = new Upload();
    private final RateLimit rateLimit = new RateLimit();
    private final Scan scan = new Scan();

    public Cors getCors() {
        return cors;
    }

    public Supabase getSupabase() {
        return supabase;
    }

    public Upload getUpload() {
        return upload;
    }

    public RateLimit getRateLimit() {
        return rateLimit;
    }

    public Scan getScan() {
        return scan;
    }

    public static class Cors {
        private List<String> allowedOrigins = List.of("http://localhost:5173", "http://127.0.0.1:5173");

        public List<String> getAllowedOrigins() {
            return allowedOrigins;
        }

        public void setAllowedOrigins(List<String> allowedOrigins) {
            this.allowedOrigins = allowedOrigins;
        }
    }

    public static class Supabase {
        private String url = "http://127.0.0.1:54321";
        private String jwtIssuer = "http://127.0.0.1:54321/auth/v1";
        private String jwksUri = "http://127.0.0.1:54321/auth/v1/.well-known/jwks.json";
        private String expectedAudience = "authenticated";
        private String serviceRoleKey = "";
        private String documentsBucket = "documents";
        private String backupsBucket = "backups";
        private int signedUrlExpirySeconds = 120;

        public String getUrl() {
            return url;
        }

        public void setUrl(String url) {
            this.url = url;
        }

        public String getJwtIssuer() {
            return jwtIssuer;
        }

        public void setJwtIssuer(String jwtIssuer) {
            this.jwtIssuer = jwtIssuer;
        }

        public String getJwksUri() {
            return jwksUri;
        }

        public void setJwksUri(String jwksUri) {
            this.jwksUri = jwksUri;
        }

        public String getExpectedAudience() {
            return expectedAudience;
        }

        public void setExpectedAudience(String expectedAudience) {
            this.expectedAudience = expectedAudience;
        }

        public String getServiceRoleKey() {
            return serviceRoleKey;
        }

        public void setServiceRoleKey(String serviceRoleKey) {
            this.serviceRoleKey = serviceRoleKey;
        }

        public String getDocumentsBucket() {
            return documentsBucket;
        }

        public void setDocumentsBucket(String documentsBucket) {
            this.documentsBucket = documentsBucket;
        }

        public String getBackupsBucket() {
            return backupsBucket;
        }

        public void setBackupsBucket(String backupsBucket) {
            this.backupsBucket = backupsBucket;
        }

        public int getSignedUrlExpirySeconds() {
            return signedUrlExpirySeconds;
        }

        public void setSignedUrlExpirySeconds(int signedUrlExpirySeconds) {
            this.signedUrlExpirySeconds = signedUrlExpirySeconds;
        }
    }

    public static class Upload {
        private long maxFileSizeBytes = 10_485_760L;
        private long maxBackupArchiveBytes = 47_185_920L;
        private long maxBackupUncompressedBytes = 62_914_560L;

        public long getMaxFileSizeBytes() {
            return maxFileSizeBytes;
        }

        public void setMaxFileSizeBytes(long maxFileSizeBytes) {
            this.maxFileSizeBytes = maxFileSizeBytes;
        }

        public long getMaxBackupArchiveBytes() {
            return maxBackupArchiveBytes;
        }

        public void setMaxBackupArchiveBytes(long maxBackupArchiveBytes) {
            this.maxBackupArchiveBytes = maxBackupArchiveBytes;
        }

        public long getMaxBackupUncompressedBytes() {
            return maxBackupUncompressedBytes;
        }

        public void setMaxBackupUncompressedBytes(long maxBackupUncompressedBytes) {
            this.maxBackupUncompressedBytes = maxBackupUncompressedBytes;
        }
    }

    public static class RateLimit {
        private boolean enabled = true;
        private int fileRequestsPerMinute = 20;
        private int generalRequestsPerMinute = 90;

        public boolean isEnabled() {
            return enabled;
        }

        public void setEnabled(boolean enabled) {
            this.enabled = enabled;
        }

        public int getFileRequestsPerMinute() {
            return fileRequestsPerMinute;
        }

        public void setFileRequestsPerMinute(int fileRequestsPerMinute) {
            this.fileRequestsPerMinute = fileRequestsPerMinute;
        }

        public int getGeneralRequestsPerMinute() {
            return generalRequestsPerMinute;
        }

        public void setGeneralRequestsPerMinute(int generalRequestsPerMinute) {
            this.generalRequestsPerMinute = generalRequestsPerMinute;
        }
    }

    public static class Scan {
        private boolean clamavEnabled = false;
        private String clamavHost = "127.0.0.1";
        private int clamavPort = 3310;
        private int clamavTimeoutMs = 5000;

        public boolean isClamavEnabled() {
            return clamavEnabled;
        }

        public void setClamavEnabled(boolean clamavEnabled) {
            this.clamavEnabled = clamavEnabled;
        }

        public String getClamavHost() {
            return clamavHost;
        }

        public void setClamavHost(String clamavHost) {
            this.clamavHost = clamavHost;
        }

        public int getClamavPort() {
            return clamavPort;
        }

        public void setClamavPort(int clamavPort) {
            this.clamavPort = clamavPort;
        }

        public int getClamavTimeoutMs() {
            return clamavTimeoutMs;
        }

        public void setClamavTimeoutMs(int clamavTimeoutMs) {
            this.clamavTimeoutMs = clamavTimeoutMs;
        }
    }
}
