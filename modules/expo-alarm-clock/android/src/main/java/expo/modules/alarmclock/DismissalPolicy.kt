package expo.modules.alarmclock

internal fun recoveryUnlocked(failureKeys: Set<String>) = failureKeys.size >= 2

internal fun addRecoveryFailure(
  savedOccurrence: String?, occurrence: String, savedFailures: Set<String>, key: String,
): Set<String> {
  val existing = if (savedOccurrence == occurrence) savedFailures else emptySet()
  return if (recoveryUnlocked(existing)) existing else existing + key
}

internal fun allowsDismissal(
  method: String, qrRequired: Boolean, faceWashEnabled: Boolean,
  emergencyEnabled: Boolean, recoveryAvailable: Boolean,
): Boolean = when (method) {
  "normal" -> !qrRequired && !faceWashEnabled
  "qr" -> !faceWashEnabled // Existing alarms can ring before upgraded QR metadata is reconciled.
  "emergency" -> emergencyEnabled || recoveryAvailable
  else -> false
}
