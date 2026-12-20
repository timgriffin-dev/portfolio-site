# Control fixture for evals/azure.mjs budget (spec 023): the cost alerts.
data "azurerm_subscription" "current" {}

variable "budget_email" {
  type        = string
  description = "Where budget alerts go. Pass it with TF_VAR_budget_email; never commit it."
  sensitive   = true
}

variable "monthly_budget" {
  type    = number
  default = 5
}

resource "azurerm_consumption_budget_subscription" "monthly" {
  name            = "budget-portfolio-monthly"
  subscription_id = data.azurerm_subscription.current.id
  amount          = var.monthly_budget
  time_grain      = "Monthly"

  time_period {
    start_date = "2026-12-01T00:00:00Z"
  }

  notification {
    enabled        = true
    threshold      = 50
    operator       = "GreaterThanOrEqualTo"
    threshold_type = "Actual"
    contact_emails = [var.budget_email]
  }

  notification {
    enabled        = true
    threshold      = 100
    operator       = "GreaterThanOrEqualTo"
    threshold_type = "Actual"
    contact_emails = [var.budget_email]
  }

  notification {
    enabled        = true
    threshold      = 100
    operator       = "GreaterThanOrEqualTo"
    threshold_type = "Forecasted"
    contact_emails = [var.budget_email]
  }

  lifecycle {
    ignore_changes = [time_period]
  }
}
