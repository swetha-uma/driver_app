let pendingOwnerDeepLink = null;

/** Queue an owner push target until the Owner shell mounts (session not ready yet / cold start). */
export function setPendingOwnerPushDeepLink(target) {
  pendingOwnerDeepLink = target;
}

/** Read and clear the queued owner deep link, or null. */
export function consumePendingOwnerPushDeepLink() {
  const next = pendingOwnerDeepLink;
  pendingOwnerDeepLink = null;
  return next;
}

/** Owner approval push data uses these relatedEntityType values from the backend. */
export function ownerPushTargetFromNotificationContent(content) {
  const data = content?.data || {};
  if (String(data.notificationSummary || '').toLowerCase() === 'owner') {
    return { tab: 'notice', notificationSummary: true };
  }
  const entityType = String(data.relatedEntityType || '').trim().toUpperCase();
  let tab;
  if (entityType === 'LEAVE_REQUEST' || entityType === 'LATE_REASON') tab = 'leave';
  else if (
    entityType === 'EMPLOYEE_SALARY_STRUCTURE'
    || entityType === 'DESIGNATION_SALARY_STRUCTURE'
    || entityType === 'SALARY_ADVANCE'
  ) tab = 'salary';
  else if (
    entityType === 'SCHOLARSHIP_REQUEST'
    || String(data.notificationType || '').toUpperCase() === 'SCHOLARSHIP_REQUEST_SUBMITTED'
  ) tab = 'scholarship';
  else if (
    entityType === 'LATE_SUMMARY'
    || String(data.notificationType || '').toUpperCase() === 'OWNER_STAFF_LATE_SUMMARY'
  ) tab = 'leave';
  else return null;

  const entityId = data.relatedEntityId || data.scholarshipRequestId;
  const requestId = entityId == null ? '' : String(entityId).trim();
  if (!requestId && entityType !== 'LATE_SUMMARY'
    && String(data.notificationType || '').toUpperCase() !== 'OWNER_STAFF_LATE_SUMMARY') return null;
  return { tab, entityType, requestId, notificationType: String(data.notificationType || '') };
}
