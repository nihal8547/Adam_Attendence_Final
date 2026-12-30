# Goal Description

Migrate and upgrade the advanced Attendance Workflow from the legacy Vue/Firebase application into the new Next.js & Express architecture. This includes enforcing 200m Geofencing, Reverse Geocoding (Address formatting), and Offline Caching & Auto-syncing.

## User Review Required

> [!WARNING]  
> **Geofence Testing:** To test the 200m geofence, we need "Job Sites" with known coordinates. Since we don't have a backend "Sites" table yet, I will hardcode a few mock sites (e.g., "Dubai Headquarters", "Downtown Site") into the frontend UI dropdown. If your browser's GPS is far away from these hardcoded coordinates, the geofence check *will* block you from punching in. Is this acceptable for testing?

## Open Questions

None at this time.

## Proposed Changes

---

### Frontend Features (`apps/web/components/PunchAction.tsx`)

#### [MODIFY] `PunchAction.tsx`
- **Punch Initialization Popup**: Instead of instantly locating the user, clicking "Punch In" will first open a modal/popup card.
- **Job/Location Selection**: Inside this popup, the user must select an Assigned Job or a generic Location from a dropdown. The dropdown will feature a "time-based" organization (e.g., jobs scheduled for today).
- **Geofence Enforcement**: Once a site is selected, we calculate the Haversine distance (`checkGeofence`). Reject punches if the user is >200 meters from the selected site's coordinates.
- **Reverse Geocoding**: Call the OpenStreetMap (Nominatim) API to convert raw GPS coordinates into a readable address string (`locationText`).
- **Offline Capabilities**:
  - Intercept network failures or check `navigator.onLine`.
  - Queue failed punches to browser `localStorage`.
  - Listen for the `window.addEventListener('online')` event to automatically push cached records to the backend.

---

### Backend Features (`apps/api/src/server.ts`)

#### [MODIFY] `server.ts`
- **Update Single Punch Endpoint**: 
  - Update `POST /api/attendance/punch` to accept and save `site` and `locationText` to the PostgreSQL database.
- **New Bulk Sync Endpoint**: 
  - Add `POST /api/attendance/sync` to accept an array of offline punches. This will iterate through the array and save the cached offline records with their original historical timestamps.

## Verification Plan

### Manual Verification
1. I will boot the backend and frontend.
2. You can navigate to the Employee portal.
3. Select a Job Site and try to Punch In. 
   - *Expectation*: If you are not physically within 200 meters of the hardcoded site coordinates, the UI will reject you and show a geofence error.
4. Disable your computer's internet (or set Chrome to Offline mode) and try to Punch.
   - *Expectation*: It will save locally to "Offline Queue".
5. Reconnect to the internet.
   - *Expectation*: The system will automatically detect the connection, sync to the backend, and clear the queue.
