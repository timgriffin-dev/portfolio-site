# The live site: a Free static web app, and an identity GitHub Actions signs in
# as through OIDC (no stored secrets) that can do nothing but fetch this app's
# deployment token.

resource "azurerm_resource_group" "site" {
  name     = "rg-portfolio-site"
  location = var.location
}

resource "azurerm_static_web_app" "site" {
  name                = "swa-portfolio-site"
  resource_group_name = azurerm_resource_group.site.name
  location            = azurerm_resource_group.site.location
  sku_tier            = "Free"
  sku_size            = "Free"
}

# ---- Who may deploy ----

resource "azurerm_user_assigned_identity" "deploy" {
  name                = "id-portfolio-deploy"
  resource_group_name = azurerm_resource_group.site.name
  location            = azurerm_resource_group.site.location
}

# GitHub mints a short-lived token per job. Azure trusts it only when its
# subject names this repo and one of its two environments, in GitHub's
# immutable-ID form (owner and repo IDs as well as names), so a repo deleted
# and recreated under the same name can't inherit this trust.
resource "azurerm_federated_identity_credential" "production" {
  name                      = "github-production"
  user_assigned_identity_id = azurerm_user_assigned_identity.deploy.id
  issuer                    = "https://token.actions.githubusercontent.com"
  audience                  = ["api://AzureADTokenExchange"]
  subject                   = "repo:timgriffin-dev@67236942/portfolio-site@1504335931:environment:production"
}

resource "azurerm_federated_identity_credential" "preview" {
  name                      = "github-preview"
  user_assigned_identity_id = azurerm_user_assigned_identity.deploy.id
  issuer                    = "https://token.actions.githubusercontent.com"
  audience                  = ["api://AzureADTokenExchange"]
  subject                   = "repo:timgriffin-dev@67236942/portfolio-site@1504335931:environment:preview"
}

# Least privilege: read this one app and list its deployment token. Nothing else.
resource "azurerm_role_definition" "swa_deployer" {
  name        = "Static Web App deployer (portfolio-site)"
  scope       = azurerm_static_web_app.site.id
  description = "Read the portfolio static web app and fetch its deployment token."

  permissions {
    actions = [
      "Microsoft.Web/staticSites/read",
      "Microsoft.Web/staticSites/listSecrets/action",
    ]
  }

  assignable_scopes = [azurerm_static_web_app.site.id]
}

resource "azurerm_role_assignment" "deploy" {
  scope              = azurerm_static_web_app.site.id
  role_definition_id = azurerm_role_definition.swa_deployer.role_definition_resource_id
  principal_id       = azurerm_user_assigned_identity.deploy.principal_id
  principal_type     = "ServicePrincipal"
}

# ---- Custom domains (cutover; see infra/README.md) ----

# The apex can't be validated by CNAME, so Azure issues a TXT token for it.
resource "azurerm_static_web_app_custom_domain" "apex" {
  count             = var.custom_domains_enabled ? 1 : 0
  static_web_app_id = azurerm_static_web_app.site.id
  domain_name       = "timgriffin.dev"
  validation_type   = "dns-txt-token"
}

# www validates through its CNAME, which must already point at the app.
resource "azurerm_static_web_app_custom_domain" "www" {
  count             = var.custom_domains_enabled && var.www_domain_enabled ? 1 : 0
  static_web_app_id = azurerm_static_web_app.site.id
  domain_name       = "www.timgriffin.dev"
  validation_type   = "cname-delegation"
}
