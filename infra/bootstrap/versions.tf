terraform {
  required_version = ">= 1.9"
  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 5.16"
    }
  }
  # No backend block: the first apply keeps local state, then
  # `terraform -chdir=infra/bootstrap init -migrate-state -backend-config=...`
  # moves it into the container this root creates (see infra/README.md).
}

# The subscription comes from ARM_SUBSCRIPTION_ID (see infra/README.md).
provider "azurerm" {
  features {}
  # The storage account has shared keys disabled, so data-plane calls use Entra ID.
  storage_use_azuread = true

  # azurerm 5.16's default registered nothing this root needs (the first apply
  # failed with MissingSubscriptionRegistration). Register exactly what it uses.
  # This runs when the provider starts, so plan does it too (free, harmless, and
  # never undone by destroy).
  resource_provider_registrations = "none"
  resource_providers_to_register  = ["Microsoft.Storage"]
}
