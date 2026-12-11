# Employee documents in SharePoint: setup (done by an administrator)

Trigon ERP can keep a copy of every employee's papers in SharePoint: one folder per employee, in a **separate** document library that only
the HR group can open. These are the steps to set it up. The ERP does not create the library, the group or the permissions by itself, and
nothing here was done on the real tenant: an administrator does it once, then switches the feature on in `.env`.

Until `M365_HR_ENABLED=1` is set, nothing changes: employee papers stay only in the ERP, as before.

## What the ERP does once it is on

- **Library**: only the library set in `M365_HR_DRIVE_ID`. The ERP refuses to start if that is the projects library
  (`M365_SHAREPOINT_DRIVE_ID`). Before it writes anything, it checks that the library's name in SharePoint is `M365_HR_LIBRARY`
  (default *Trigon ERP Documents - HR*). If the name does not match, nothing is saved and the settings screen says why.
- **Folders**: `T001 - <employee name>/` with the sub-folders `01 Identity`, `02 Contracts`, `03 Medical & Insurance`, `04 Leave`,
  `05 Payroll`, `06 Letters`, `07 Disciplinary`, `08 Training & HSE`, `09 Offboarding` and `99 Other`.
  - A folder is created automatically for every employee who has an employee number.
  - The folder belongs to the employee number, not the name. A new name renames the same folder; it never creates a second one.
  - The folders of employees who have left are kept, and the ERP never deletes anything there.
- **Saved automatically** (from the day the feature is switched on):
  - Employee attachments, into the sub-folder of their **Document type**; with no type they go to `99 Other`.
  - Final payslips (`05 Payroll`).
  - Issued HR letters such as the salary certificate or NOC (`06 Letters`).
  - Approved leave (`04 Leave`).
  - The final settlement (`09 Offboarding`).
- **File names**: `T002 - Passport - 2026-12-11.pdf`. The same name again becomes a new version of the same file, and SharePoint keeps
  the earlier versions.
- **Same queue and retry as project files.** If Microsoft is unavailable, the ERP tries again by itself (1, 2, 4… minutes, at most every
  6 hours) and nothing is lost.
- **Never**: an employee file never goes to the projects library, Teams, Outlook or To Do. The ERP logs record only the record number and
  the result, never the file name.
- **Expiry dates** stay in the ERP, and their alerts work as before.

## 1. Create the HR group

In the Microsoft 365 admin centre, go to **Teams & groups** → **Active teams & groups** → **Security groups** (or Microsoft 365 group) and
choose **Add a group**.

1. Name it **TRIGON HR** (or another name; put that name in `M365_HR_GROUP`).
2. Add as members only the people who may see employee files, such as the manager and the accountant / HR officer.

## 2. Create the HR library with unique permissions

Do this on the same SharePoint site the ERP already uses for project files. A separate site is also possible: see the note in step 5.

1. Open the site → **New** → **Document library** → name it **Trigon ERP Documents - HR** (or another name; put that exact name in
   `M365_HR_LIBRARY`).
2. Open the library → **Settings** (gear) → **Library settings** → **Permissions for this document library**.
3. Choose **Stop Inheriting Permissions**.
4. Remove every group that is there (site Members, Visitors and Owners if you do not want site owners to see HR files) → **Remove User
   Permissions**.
5. **Grant Permissions** → **TRIGON HR** → *Edit* (or *Contribute*). Clear **Share everything in this folder** emails if offered.
6. Check: **Check Permissions** for a normal staff member should show *None*.

Do **not** put HR files in *Trigon ERP Documents - Trigon Civil Projects* or any other library.

## 3. Find the library ID

In [Graph Explorer](https://developer.microsoft.com/graph/graph-explorer), signed in as an administrator:

```
GET https://graph.microsoft.com/v1.0/sites/{site-id}/drives?$select=id,name
```

Copy the `id` of *Trigon ERP Documents - HR* (it starts with `b!`). This is `M365_HR_DRIVE_ID`. The site ID is the one already in
`M365_SHAREPOINT_SITE_ID`.

## 4. Give the ERP app access to that library

The ERP writes with its application permission (**Sites.Selected**) on the site, the same way as for project files. A library with unique
permissions does not always pass the site grant on. So after step 2:

1. Run the ERP's **Test HR library** check (step 6). If it shows the library name, access is fine.
2. If it fails with *does not have the permission*, give the app write access to that library. Either:
   - grant the app **write** on the site again (`POST /sites/{site-id}/permissions` with the app's client ID; see `M365.md` →
     *SharePoint setup*), then test again; or
   - use the newer per-library permission **Lists.SelectedOperations.Selected** (application) and grant the app `write` on the HR library
     only: `POST /sites/{site-id}/lists/{list-id}/permissions`. This is the narrowest option.

The ERP never needs a group or directory permission. Who may press **Open folder** in the ERP comes from `M365_HR_USERS` (step 5), and
who may actually open the folder in SharePoint is decided by SharePoint (the TRIGON HR group).

## 5. Settings in `.env` (next to `server.js`; never in git)

```
M365_HR_ENABLED=1
M365_HR_DRIVE_ID=b!...the HR library ID...
M365_HR_LIBRARY=Trigon ERP Documents - HR
M365_HR_GROUP=TRIGON HR
# ERP user names or Microsoft addresses of the TRIGON HR members: only they see "Open folder" in the employee file
M365_HR_USERS=manager.username,accountant.username
# optional: the first day saved automatically (default: the day it is switched on). Older papers go through the migration (step 7)
#M365_HR_AUTO_FROM=2026-12-11
# optional: M365_HR_AUTO=0 pauses the automatic saving of employee documents
```

Microsoft 365 itself must already be configured (`M365_ENABLED`, tenant, client ID and secret). The HR library can be used on a different
site from the projects library: only the library ID matters, as long as the app has access there (step 4).

Restart the ERP so it reads the new settings.

## 6. Check

1. Go to Settings → **Microsoft 365 integration** → *Employee documents (SharePoint)*. It should say **Configured**, show the library and
   group names, and the number of members who see *Open folder*.
2. Press **Test HR library**. It shows the library's name and writes nothing.
3. Open an employee: the **Microsoft 365 · Employee file** box shows *Queued* and then *Saved*. The folder `T001 - …` with its 10
   sub-folders appears in the library.
4. As a TRIGON HR member, press **Open folder**. As a non-member (for example another accountant who is not in `M365_HR_USERS`), the button
   is not shown.

## 7. Existing employee documents (migration)

1. Settings → Microsoft 365 integration → **Employee documents migration plan (dry run)**. This lists every file and its target
   (`library/T001 - name/01 Identity/T001 - Passport - date.pdf`). Nothing is uploaded.
2. Check the list. If a file is in the wrong sub-folder, set its **Document type** on the employee first.
3. Press **Run the migration**. The files join the automatic saving queue, so you see the same progress and retries as everything else.
   It can be run again: files that are already there are skipped.

## Switching it off / rollback

Set `M365_HR_ENABLED=0` and restart. Nothing more is saved, and nothing is deleted in SharePoint or the ERP. To start again later, set it
back to `1`. The queue continues where it stopped, and the folders already made are reused through their IDs.
