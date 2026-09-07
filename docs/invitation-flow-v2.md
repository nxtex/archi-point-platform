# Invitation flow

Public invitation links include display data so the signup page can render without an authenticated Firestore read. The token remains the trusted identifier and is validated against Firestore after Firebase Authentication succeeds.