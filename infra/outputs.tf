# The app's deployment token is deliberately not an output: the workflow fetches
# it at run time with the identity's narrow role.

data "azurerm_client_config" "current" {}

output "default_hostname" {
  description = "The app's own hostname; the cutover CNAMEs point here."
  value       = azurerm_static_web_app.site.default_host_name
}

output "static_web_app_name" {
  description = "Repo variable SWA_NAME."
  value       = azurerm_static_web_app.site.name
}

output "resource_group_name" {
  description = "Repo variable SWA_RESOURCE_GROUP."
  value       = azurerm_resource_group.site.name
}

output "client_id" {
  description = "Repo secret AZURE_CLIENT_ID: the deploy identity, stored as a secret so logs mask it (it grants no access alone)."
  value       = azurerm_user_assigned_identity.deploy.client_id
}

output "tenant_id" {
  description = "Repo secret AZURE_TENANT_ID: stored as a secret so logs mask it (it grants no access alone)."
  value       = data.azurerm_client_config.current.tenant_id
}

output "subscription_id" {
  description = "Repo secret AZURE_SUBSCRIPTION_ID: stored as a secret so logs mask it (it grants no access alone)."
  value       = data.azurerm_client_config.current.subscription_id
}

output "apex_validation_token" {
  description = "Value of the TXT @ record at cutover (empty until custom_domains_enabled)."
  value       = one(azurerm_static_web_app_custom_domain.apex[*].validation_token)
  sensitive   = true
}
