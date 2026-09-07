# Invitations ArchiPoint.

Invitation links are generated with the invitation display data in the URL so the public signup page can render without an authenticated Firestore read.

The `token` remains the trusted identifier. URL fields such as name, email, role, employeeId and organizationId are only bootstrap/display data and must not be used for authorization.

After Firebase Authentication creates the account, the app validates the token against the real Firestore invitation before creating the user profile.
