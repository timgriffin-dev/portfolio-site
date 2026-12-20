terraform {
  required_version = ">= 1.9"
  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 5.16"
    }
  }

  # State lives in the storage infra/bootstrap made, reached with the Entra
  # sign-in (no storage keys anywhere).
  backend "azurerm" {
    resource_group_name  = "rg-portfolio-tfstate"
    storage_account_name = "sttgportfoliotfstate"
    container_name       = "tfstate"
    key                  = "site.tfstate"
    use_azuread_auth     = true
  }
}

# The subscription comes from ARM_SUBSCRIPTION_ID (see infra/README.md).
provider "azurerm" {
  features {}

  # azurerm 5.16's default doesn't register what this root needs. Register
  # exactly that: static web app, managed identity, budget. This runs when
  # the provider starts, so plan does it too (free, harmless, never undone by
  # destroy).
  resource_provider_registrations = "none"
  resource_providers_to_register = [
    "Microsoft.Web",
    "Microsoft.ManagedIdentity",
    "Microsoft.Consumption",
  ]
}
