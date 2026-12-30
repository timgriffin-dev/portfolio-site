# Control fixture for evals/azure.mjs infra (spec 023): only the parts the static checks read.
terraform {
  backend "azurerm" {
    resource_group_name  = "rg-portfolio-tfstate"
    storage_account_name = "stportfoliotfstate"
    container_name       = "tfstate"
    key                  = "site.tfstate"
    use_azuread_auth     = true
  }
}

resource "azurerm_static_web_app" "site" {
  name                = "swa-portfolio-site"
  resource_group_name = azurerm_resource_group.site.name
  location            = var.location
  sku_tier            = "Free"
  sku_size            = "Free"
}

resource "azurerm_static_web_app_custom_domain" "apex" {
  static_web_app_id = azurerm_static_web_app.site.id
  domain_name       = "timgriffin.dev"
  validation_type   = "dns-txt-token"
}

resource "azurerm_static_web_app_custom_domain" "www" {
  static_web_app_id = azurerm_static_web_app.site.id
  domain_name       = "www.timgriffin.dev"
  validation_type   = "cname-delegation"
}

resource "azurerm_user_assigned_identity" "deploy" {
  name                = "id-portfolio-deploy"
  resource_group_name = azurerm_resource_group.site.name
  location            = var.location
}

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

resource "azurerm_role_definition" "swa_deployer" {
  name  = "Static Web App deployer (portfolio-site)"
  scope = azurerm_static_web_app.site.id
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
}

output "default_hostname" {
  value = azurerm_static_web_app.site.default_host_name
}
