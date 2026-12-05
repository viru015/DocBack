import { getUserFacingActionError } from './authRequestRunner.ts'
import type { AuthProviderKind } from './supabaseAuthClient.ts'

export const ACCOUNT_DELETE_CONFIRMATION_TEXT = 'DELETE'

export function isDeleteConfirmationValid(input: string): boolean {
  return input === ACCOUNT_DELETE_CONFIRMATION_TEXT
}

export interface AccountDeletionControllerDeps {
  getAuthProvider: () => AuthProviderKind
  hasRecentReauthentication: () => boolean
  reauthenticateWithPassword: (password: string) => Promise<unknown>
  deleteProfileWithAuth: () => Promise<void>
  clearLocalAuthState: () => void
  onWorkspaceCleared: () => void
  onAuthenticatedChange: (authenticated: boolean) => void
  onAuthMetadataChange?: () => void
}

/**
 * Coordinates frontend account deletion confirmation, recent reauthentication
 * (password or Google OAuth), duplicate-submission prevention, and safe
 * post-deletion session/workspace cleanup.
 */
export function createAccountDeletionController(deps: AccountDeletionControllerDeps) {
  let deleting = false

  function isDeleting(): boolean {
    return deleting
  }

  async function executeAccountDeletion(options: {
    confirmationText: string
    password?: string
  }): Promise<void> {
    if (deleting) {
      throw new Error('Account deletion is already in progress.')
    }
    if (!isDeleteConfirmationValid(options.confirmationText)) {
      throw new Error(`Please type ${ACCOUNT_DELETE_CONFIRMATION_TEXT} to confirm permanent deletion.`)
    }

    deleting = true
    try {
      const provider = deps.getAuthProvider()
      if (provider === 'password') {
        const password = options.password ?? ''
        if (!password) {
          throw new Error('Please enter your current password to verify your identity.')
        }
        await deps.reauthenticateWithPassword(password)
        deps.onAuthMetadataChange?.()
      } else if (!deps.hasRecentReauthentication()) {
        throw new Error('Please reauthenticate with Google before deleting your account.')
      }

      await deps.deleteProfileWithAuth()

      // Clear local auth and workspace state strictly after confirmed 204 deletion
      deps.clearLocalAuthState()
      deps.onAuthMetadataChange?.()
      deps.onWorkspaceCleared()
      deps.onAuthenticatedChange(false)
    } finally {
      deleting = false
    }
  }

  return {
    isDeleting,
    executeAccountDeletion,
    formatErrorMessage: (err: unknown) =>
      getUserFacingActionError(err, 'Account deletion failed. Your account was not deleted.'),
  }
}
