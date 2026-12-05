package com.docback.exception;

import org.springframework.http.HttpStatus;

/**
 * Raised when server-side account deletion fails during external identity removal
 * or post-deletion cleanup. Messages are always safe for client display.
 */
public class AccountDeletionException extends RuntimeException {

    private final HttpStatus status;

    public AccountDeletionException(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }

    public AccountDeletionException(HttpStatus status, String message, Throwable cause) {
        super(message, cause);
        this.status = status;
    }

    public HttpStatus getStatus() {
        return status;
    }
}
