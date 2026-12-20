variable "location" {
  type        = string
  description = "Azure region for the state storage."
  default     = "eastus2"
}

variable "state_storage_account_name" {
  type        = string
  description = "Globally unique name of the storage account that holds Terraform state. infra/versions.tf's backend block repeats it."
  default     = "sttgportfoliotfstate"
}
