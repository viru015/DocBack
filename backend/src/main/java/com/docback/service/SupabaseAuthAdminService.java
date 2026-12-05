package com.docback.service;

import java.util.UUID;

/**
 * Server-side interface to Supabase Auth Admin user management operations.
 * Implementations must only run on the backend with the service-role credential.
 */
public interface SupabaseAuthAdminService {

    /**
     * Permanently deletes the user identity from Supabase Auth.
     * Implementations should treat missing-user responses (HTTP 404) as idempotent success.
     */
    void deleteUser(UUID userId);
}
