# Deploy the restaurant apps from Windows

Use one Firebase project. Each React app gets its own [Hosting site](https://firebase.google.com/docs/hosting/multisites). All four sites [forward API requests to Cloud Run](https://firebase.google.com/docs/hosting/cloud-run), where Django uses Cloud SQL for PostgreSQL. Keep the React apps' same-origin requests, staff tokens and visit IDs. `DJANGO_API_ORIGIN` only configures the local Vite proxy.

| App | Build folder | Address after deployment |
| --- | --- | --- |
| Customer menu | `customer/dist` | `https://PROJECT_ID.web.app` |
| Main admin | `main-admin/dist` | `https://PREFIX-main.web.app` |
| Restaurant admin | `restaurant-admin/dist` | `https://PREFIX-owner.web.app` |
| Cashier | `cashier/dist` | `https://PREFIX-cashier.web.app` |

This walkthrough assumes a **new, empty project and database**. It uses Mumbai (`asia-south1`) and the default Hosting site for the customer menu. If you have live sites or data, use a separate staging project first. Django migrations create the schema. They won't copy accounts, menus, QR codes or orders from SQLite.

## 1. Create the project and sign in

Review [Cloud SQL pricing](https://cloud.google.com/sql/pricing) first. A running database costs money even with no orders. Create a project in the [Firebase console](https://console.firebase.google.com/), link billing to enable Blaze and set a billing alert. Install the [Google Cloud CLI for Windows](https://cloud.google.com/sdk/docs/install-sdk) and open a fresh PowerShell window. Node.js is already installed on this computer.

Run each block in order in the **same window**. Stop on any error. Replace the project ID and pick a short, globally unique prefix for the three staff sites. Each full site ID must fit within 30 characters.

```powershell
$Project = 'your-firebase-project-id'
$Prefix = 'your-short-unique-name'
$Region = 'asia-south1'
$Front = 'C:\Users\muham\OneDrive\Desktop\Restaurat_Frontend'
$Back = 'C:\Users\muham\OneDrive\Desktop\Restaurat_project'
$Sites = [ordered]@{
    customer = $Project
    'main-admin' = "$Prefix-main"
    'restaurant-admin' = "$Prefix-owner"
    cashier = "$Prefix-cashier"
}

npm.cmd install -g firebase-tools
firebase.cmd login
gcloud.cmd auth login
firebase.cmd projects:list
gcloud.cmd projects describe $Project
```

Confirm the same project ID appears in both tools. Use a project where you can enable APIs, grant roles, create resources and deploy public services. Commands below explicitly select this project.

## 2. Map the four Hosting sites

Check the site list first. If your default site has a different ID, update `$Sites['customer']`. If the list is empty, set up Hosting in the Firebase console and check the list again.

```powershell
Set-Location -LiteralPath $Front
firebase.cmd hosting:sites:list --project $Project
```

The next block creates the three staff sites. It writes `firebase.json` and saves target mappings in `.firebaserc` in the frontend folder. If you already created the sites, skip the `hosting:sites:create` command and its error check.

```powershell
if (Test-Path -LiteralPath firebase.json) { throw 'Review existing firebase.json first.' }
$Hosting = foreach ($Target in $Sites.Keys) {
    @{
        target = $Target
        public = "$Target/dist"
        rewrites = @(
            @{ source = '/api/**'; run = @{ serviceId = 'restaurant-api'; region = $Region } }
            @{ source = '**'; destination = '/index.html' }
        )
    }
}
@{ hosting = $Hosting } | ConvertTo-Json -Depth 8 | Set-Content -Encoding ascii firebase.json

foreach ($Target in $Sites.Keys) {
    $Site = $Sites[$Target]
    if ($Target -ne 'customer') {
        firebase.cmd hosting:sites:create $Site --project $Project
        if ($LASTEXITCODE) { throw "Could not create $Site" }
    }
    firebase.cmd target:apply hosting $Target $Site --project $Project
    if ($LASTEXITCODE) { throw "Could not map $Target" }
}
```

Keep the API rewrite first so API calls reach Django before the React fallback. Leave trailing slashes intact. All sites use the same Django service. Keep the built-in Django `/admin/` on the Cloud Run URL because [Hosting filters cookies](https://firebase.google.com/docs/hosting/manage-cache#using_cookies). The React main-admin app signs in via the API.

## 3. Prepare PostgreSQL and secrets

```powershell
gcloud.cmd services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com sqladmin.googleapis.com secretmanager.googleapis.com compute.googleapis.com --project $Project
```

1. In [Cloud SQL](https://console.cloud.google.com/sql/instances), select this Firebase project. Create a PostgreSQL 16 instance named `restaurant-db` in `asia-south1`. Choose a size within your budget, enable backups, and use the per-instance CA and public IP for the [managed Cloud SQL connection](https://cloud.google.com/sql/docs/postgres/connect-run). Leave authorized networks empty. Save the postgres administrator password privately.
2. Create a database named `restaurant`. Open Cloud SQL Studio for **that database** as `postgres` and run the SQL below once. It lets the app create and manage its own tables.

```sql
CREATE ROLE restaurant_app LOGIN;
GRANT CONNECT ON DATABASE restaurant TO restaurant_app;
GRANT USAGE, CREATE ON SCHEMA public TO restaurant_app;
```

3. Generate a unique database password in your password manager. Set it at the interactive prompt.

```powershell
gcloud.cmd sql users set-password restaurant_app --instance=restaurant-db --prompt-for-password --project $Project
```

4. In [Secret Manager](https://console.cloud.google.com/security/secret-manager), create these secrets in the same project. Use plain values without quotes or trailing newlines. The commands use version 1 of each secret.

| Name | Value |
| --- | --- |
| `restaurant-db-password` | The password just set for restaurant_app |
| `restaurant-django-key` | A new, independently generated random key of 64 characters or more |
| `restaurant-first-password` | A unique strong password for the first main-admin account |

Keep secrets out of React, shell history, source control and the container image.

## 4. Give Django access and prepare the image repository

```powershell
$Account = "restaurant-runtime@$Project.iam.gserviceaccount.com"
gcloud.cmd iam service-accounts create restaurant-runtime --project $Project
gcloud.cmd projects add-iam-policy-binding $Project "--member=serviceAccount:$Account" --role=roles/cloudsql.client
foreach ($Secret in 'restaurant-db-password','restaurant-django-key','restaurant-first-password') {
    gcloud.cmd secrets add-iam-policy-binding $Secret "--member=serviceAccount:$Account" --role=roles/secretmanager.secretAccessor --project $Project
    if ($LASTEXITCODE) { throw "Check access for $Secret" }
}
gcloud.cmd artifacts repositories create restaurant --repository-format=docker --location $Region --project $Project
```

If the newly created account isn't found, wait for IAM to propagate and retry the failed binding. The build identity is separate. If a build reports permission denied, check [Cloud Build permissions](https://cloud.google.com/build/docs/cloud-build-service-account) for the account shown by `gcloud.cmd builds get-default-service-account --project $Project`.

## 5. Build Django from a clean folder

The backend contains local databases and credentials. Stage only the Python source, HTML templates, manage.py and requirements. This block adds Gunicorn, WhiteNoise and a Cloud Run settings module **only to the temporary build**. Cloud Run terminates HTTPS. Its [proxy header](https://docs.djangoproject.com/en/5.2/ref/settings/#secure-proxy-ssl-header) lets Django enforce HTTPS without redirecting API requests. Use this setting only behind a trusted HTTPS proxy.

```powershell
$Stage = Join-Path $env:TEMP ("restaurant-build-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $Stage | Out-Null
Copy-Item -LiteralPath "$Back\manage.py","$Back\requirements.txt" -Destination $Stage
Get-ChildItem -LiteralPath "$Back\config","$Back\restaurant" -Recurse -File |
    Where-Object { $_.Extension -in '.py','.html' } |
    ForEach-Object {
        $Destination = Join-Path $Stage $_.FullName.Substring($Back.Length + 1)
        New-Item -ItemType Directory -Path (Split-Path $Destination) -Force | Out-Null
        Copy-Item -LiteralPath $_.FullName -Destination $Destination
    }

@'
from .settings import *

SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
MIDDLEWARE = [MIDDLEWARE[0], "whitenoise.middleware.WhiteNoiseMiddleware", *MIDDLEWARE[1:]]
'@ | Set-Content -Encoding ascii "$Stage\config\cloudrun.py"

@'
FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt gunicorn==27.0.1 whitenoise==6.12.0
COPY manage.py .
COPY config/ config/
COPY restaurant/ restaurant/
RUN DJANGO_SECRET_KEY="$(python -c 'import secrets; print(secrets.token_urlsafe(64))')" python manage.py collectstatic --noinput --verbosity 0
ENV DJANGO_ENV=production DJANGO_SETTINGS_MODULE=config.cloudrun
USER 10001
CMD ["sh", "-c", "exec gunicorn config.wsgi:application --bind 0.0.0.0:$PORT --workers 1 --threads 8 --timeout 60"]
'@ | Set-Content -Encoding ascii "$Stage\Dockerfile"

Get-ChildItem -LiteralPath $Stage -Recurse -Force -File | Select-Object FullName
```

Review the list before uploading. It should include the migrations and exclude `.env`, `.django-secret`, `.venv` and all SQLite files. The collectstatic step uses a disposable build key. The runtime gets its actual key from Secret Manager.

```powershell
$Tag = Get-Date -Format 'yyyyMMddHHmmss'
$Image = "$Region-docker.pkg.dev/$Project/restaurant/api:$Tag"
gcloud.cmd builds submit $Stage --tag $Image --region $Region --project $Project
if ($LASTEXITCODE) { throw 'Build failed. Stop here.' }
```

## 6. Run migrations and create the first main admin

Use the same image and database for [Cloud Run jobs](https://cloud.google.com/sdk/gcloud/reference/run/jobs/deploy) and the web service. The environment file outside the build folder contains only public configuration. Django uses the customer origin to create seat QR links. The Cloud SQL socket uses the managed encrypted connection.

```powershell
$Number = gcloud.cmd projects describe $Project --format="value(projectNumber)"
$Connection = gcloud.cmd sql instances describe restaurant-db --project $Project --format="value(connectionName)"
if (!$Number -or !$Connection) { throw 'Check project and Cloud SQL instance.' }
$RunHost = "restaurant-api-$Number.$Region.run.app"
$Allowed = @($RunHost)
foreach ($Site in $Sites.Values) { $Allowed += "$Site.web.app", "$Site.firebaseapp.com" }
$EnvFile = "$Stage.yaml"
@"
DJANGO_ALLOWED_HOSTS: "$($Allowed -join ',')"
MENU_BASE_URL: "https://$($Sites['customer']).web.app"
POSTGRES_DB: "restaurant"
POSTGRES_USER: "restaurant_app"
POSTGRES_HOST: "/cloudsql/$Connection"
POSTGRES_PORT: "5432"
"@ | Set-Content -Encoding ascii $EnvFile

$Common = @("--image=$Image", "--project=$Project", "--region=$Region",
    "--service-account=$Account", "--set-cloudsql-instances=$Connection", "--env-vars-file=$EnvFile")
$Secrets = 'DJANGO_SECRET_KEY=restaurant-django-key:1,POSTGRES_PASSWORD=restaurant-db-password:1'
$Job = @('--command=python','--max-retries=0','--wait')
gcloud.cmd run jobs deploy restaurant-check @Common @Job "--set-secrets=$Secrets" "--args=manage.py,check,--deploy"
if ($LASTEXITCODE) { throw 'Check failed. Inspect the job logs.' }
gcloud.cmd run jobs deploy restaurant-migrate @Common @Job "--set-secrets=$Secrets" "--args=manage.py,migrate,--noinput"
if ($LASTEXITCODE) { throw 'Migration failed. Inspect the job logs.' }
```

Review the check job logs. The current settings produce HSTS warnings W005 and W021. Only enable subdomain HSTS and preloading after reviewing the domains you control.

**First deployment only**. Replace the email below. This creates the username `platformadmin`. After success, remove the runtime account's access to the bootstrap password. Save the password in your password manager.

```powershell
$Email = 'your-email@example.com'
gcloud.cmd run jobs deploy restaurant-first-admin @Common @Job "--set-secrets=$Secrets,DJANGO_SUPERUSER_PASSWORD=restaurant-first-password:1" "--args=manage.py,createsuperuser,--noinput,--username,platformadmin,--email,$Email"
if ($LASTEXITCODE) { throw 'Inspect the first-admin job logs before retrying.' }
gcloud.cmd secrets remove-iam-policy-binding restaurant-first-password "--member=serviceAccount:$Account" --role=roles/secretmanager.secretAccessor --project $Project
```

## 7. Publish the API, then the React apps

The next command makes the Cloud Run service publicly reachable, including Django's own admin login. Django still enforces authentication and permissions. The limits below are starter values for a small deployment.

```powershell
gcloud.cmd run deploy restaurant-api @Common "--set-secrets=$Secrets" --allow-unauthenticated --concurrency=8 --max-instances=3
if ($LASTEXITCODE) { throw 'Cloud Run deployment failed.' }

$Service = gcloud.cmd run services describe restaurant-api --region $Region --project $Project --format=json | ConvertFrom-Json
$Urls = @($Service.status.url)
$Extra = $Service.metadata.annotations.'run.googleapis.com/urls'
if ($Extra) { $Urls += ($Extra | ConvertFrom-Json) }
foreach ($Url in $Urls) {
    $Name = ([uri]$Url).Host
    if ($Name -and $Name -notin $Allowed) { $Allowed += $Name }
}
$Config = Get-Content -LiteralPath $EnvFile
$Config[0] = 'DJANGO_ALLOWED_HOSTS: "' + ($Allowed -join ',') + '"'
$Config | Set-Content -Encoding ascii $EnvFile
gcloud.cmd run services update restaurant-api --env-vars-file $EnvFile --region $Region --project $Project
if ($LASTEXITCODE) { throw 'Check the service hostnames.' }
curl.exe -i "https://$RunHost/api/me/"
```

Expect **401 with JSON** when signed out. This confirms Django is handling the route. Resolve any 400, redirect or server error before publishing Hosting.

```powershell
Set-Location -LiteralPath $Front
npm.cmd ci
if ($LASTEXITCODE) { throw 'Dependency install failed.' }
npm.cmd run build
if ($LASTEXITCODE) { throw 'Build failed.' }
firebase.cmd deploy --only hosting --project $Project
if ($LASTEXITCODE) { throw 'Hosting deployment failed.' }
foreach ($Target in $Sites.Keys) {
    $Origin = "https://$($Sites[$Target]).web.app"
    Write-Output "$Target  $Origin"
    curl.exe -i "$Origin/api/me/"
}
```

Each site should give the same 401 JSON response. A 200 HTML page usually means the React fallback caught the API request. A 400 can mean the incoming hostname is missing from `DJANGO_ALLOWED_HOSTS`. Use exact hostnames without schemes or paths. A redirect can mean Django did not recognize the forwarded HTTPS scheme.

Sign in on the main-admin site with `platformadmin`. Create a restaurant and owner. Sign in as the owner to add a cashier, product and table. Download a **new** QR code and scan it on a phone. Check that it opens the customer site with `?code=...`, then place a test order and confirm it appears in the cashier app.

## Later releases

* For frontend changes, use the frontend build and Hosting deploy block in step 7. Keep `firebase.json` and `.firebaserc` for future deployments. Ignore the local `.firebase/` cache in Git.
* For backend changes, restore the variables from step 1 and `$Account` from step 4. Repeat steps 5 and 6, skipping first-admin creation, then run the API block of step 7. Back up the production database and review migrations for compatibility with the previous revision before applying them.
* If you change the customer domain, update `MENU_BASE_URL` and the allowed hosts. Reissue seat QR codes for the new origin. If you rotate secrets, update the pinned version numbers for both jobs and service.
