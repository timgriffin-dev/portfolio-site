variable "location" {
  type        = string
  description = "Azure region for the static web app (and later its managed Functions)."
  default     = "eastus2"
}

variable "custom_domains_enabled" {
  type        = bool
  description = "Adds timgriffin.dev (TXT token). Turn on at cutover; see infra/README.md."
  default     = false
}

variable "www_domain_enabled" {
  type        = bool
  description = "Adds www.timgriffin.dev (CNAME delegation). Turn on only after the www CNAME points at the app."
  default     = false
}
