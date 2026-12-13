---
title: "Network-as-Code for Cisco ISE: YAML in, Policy Out with OpenTofu"
layout: single
tags:
  - ise
  - network-as-code
  - opentofu
  - terraform
  - yaml
  - sda
  - trustsec
toc: true
toc_label: "Outline"
toc_icon: "fa fa-spinner fa-spin"
toc_sticky: True
description: What if your entire Cisco ISE policy — identity groups, users, authorization profiles, SGTs and policy rules — lived in a handful of YAML files and was pushed to ISE with one command?
categories: posts
sitemap: true
keywords: ise, network-as-code, opentofu, terraform, yaml, trustsec, sgt, nac-ise, netascode
---

What if your entire Cisco ISE policy — identity groups, users, authorization profiles, SGTs and policy rules — lived in a handful of YAML files, and you could push it to ISE with one command?

That's the idea behind [Network-as-Code (NaC)](https://netascode.cisco.com/). Instead of clicking through the ISE GUI (Administration → Identity Management → Policy → Work Centers...) and hoping you remembered every step the last time you built the lab, you describe the **desired state** in YAML, and [OpenTofu](https://opentofu.org/) makes ISE match it. Change a line, run `tofu apply`, and only the difference is pushed.

The [nac-ise](https://registry.terraform.io/modules/netascode/nac-ise/ise/latest) module from the Network-as-Code project does the heavy lifting. It reads your YAML, builds one data model, and maps it onto the [CiscoDevNet/ise](https://registry.terraform.io/providers/CiscoDevNet/ise/latest) provider resources — including the ordering and dependencies between them. You never write a single `resource` block.

In this post I'll walk through a real (lab) example from my SDA AutoPOD: four small YAML files and a **main.tf**. 
More importantly, I'll show **how the YAML files link together** — because that's the part that isn't obvious from the documentation, and it's where most first-time errors come from.

Here is a quick outline:

- What components and environment you need.
- The `main.tf` that ties it all together.
- Writing YAML faster with the Red Hat YAML extension in VS Code.
- How the YAML files are organised, and how they reference each other.
- A walk-through of each file: identity, network access, TrustSec, system.
- Lessons learned and things to watch out for (secrets!).

### Components used

- [OpenTofu](https://opentofu.org/) v1.13.11 — open-source Terraform fork. Terraform >= 1.11 works as well.
- [Network-as-Code](https://netascode.cisco.com/) — framework for managing network infrastructure as code.
- [nac-ise](https://registry.terraform.io/modules/netascode/nac-ise/ise/latest) module v1.1.0 — Network-as-Code module for Cisco ISE.
- [CiscoDevNet/ise](https://registry.terraform.io/providers/CiscoDevNet/ise/latest) provider v0.5.2 — talks to ISE via the ERS and OpenAPI interfaces.
- [netascode/utils](https://registry.terraform.io/providers/netascode/utils/latest) provider v2.0.0 — reads and merges the YAML files (pulled in automatically by the module).
- [VS Code](https://code.visualstudio.com/) — editing the YAML.
- [My YAML files](https://github.com/Peter-Nhan/CIsco_ISE_OpenTofu) — contains the YAML definitions for ISE configuration used in this blog.
- **Cisco ISE** — v3.5.0.527 Patch 4 - lab instance with ERS / OpenAPI enabled.


[![](/assets/images/2026-12-10-NaC-ISE-ERS.png)](/assets/images/2026-12-10-NaC-ISE-ERS.png)

### The big picture
Before looking at any YAML, here is the flow from files on my laptop to configuration in ISE.

[![](/assets/images/2026-12-10-NaC-ISE-Overview.png)](/assets/images/2026-12-10-NaC-ISE-Overview.png)

The workflow is the same as any infrastructure-as-code project:

1. **Write** the desired state in YAML.
2. **Plan** — OpenTofu compares the YAML with the state file and ISE, and shows what will be created, changed or destroyed.
3. **Apply** — the provider pushes the changes to ISE through its APIs.

### Code break down (main.tf)
This is the entire "program". Everything else is data.

{% highlight yaml linenos %}
terraform {
  required_providers {
    ise = {
      source  = "CiscoDevNet/ise"
      version = "~> 0.5.0"
    }
  }
}

provider "ise" {
}

module "ise" {
  source           = "netascode/nac-ise/ise"
  version          = "1.1.0"
  yaml_directories = ["data/"]
}
{% endhighlight %}
**Line-by-line explanation:**

Line 2 **required_providers / ise** — pins the CiscoDevNet ISE provider to the `0.5.x` series so a provider update doesn't surprise you in the middle of a change window. This is what I used, but you can adjust the version as needed for your environment.

Line 10 ** provider "ise" {}** — intentionally empty. The provider reads its connection details (URL, username, password) from environment variables, so no credentials land in the repo. More on that in the next section.

Line 13 ** source = "netascode/nac-ise/ise"** — the Network-as-Code module from the Terraform/OpenTofu registry. `tofu init` downloads it into `.terraform/modules/`.

Line 16 **yaml_directories = ["data/"]** — the important one. The module reads **every** `*.yaml` file in this directory and **merges them into a single data model**. There's also a `yaml_files` option if you prefer to list files one by one.

### Connecting to ISE: environment variables

Notice that `main.tf` has no URL, username or password anywhere. The `provider "ise" {}` block is empty on purpose — the CiscoDevNet/ise provider falls back to environment variables for its connection settings. Set them in the shell before running OpenTofu:

```bash
export ISE_URL=https://10.66.69.25
export ISE_USERNAME=admin
export ISE_PASSWORD='<YOUR_ISE_ADMIN_PASSWORD>'
```

| Variable | Provider argument | Purpose |
|---|---|---|
| `ISE_URL` | `url` | Base URL of the ISE Primary Admin Node (PAN). `https://10.66.69.25` in my lab. |
| `ISE_USERNAME` | `username` | An ISE admin account with ERS/OpenAPI access. |
| `ISE_PASSWORD` | `password` | That account's password. |

**Why environment variables?**
- **Nothing sensitive in Git.** `main.tf` and the YAML can be committed and shared; credentials only exist in your shell session.
- **Same code, different ISE.** Point `ISE_URL` at a different node and the identical files configure a second POD, a pre-prod or a production deployment.
- **CI/CD friendly.** A pipeline injects the same three variables from its secret store — no code change.

**Tips:**
- **Quote the password.** Characters like `!` are special in zsh and bash. Single quotes (`'...'`) stop the shell from expanding them — an unquoted `Police1!` can trigger history expansion in an interactive bash session.
- **Variables live per shell.** Each new terminal (or the integrated terminal in VS Code) needs them exported again. Add them to a git-ignored `.env` file and `source .env` if you want it repeatable.
- **Self-signed certificates.** A lab ISE usually has a self-signed admin certificate. Allow insecure HTTPS client. This can also be set as the ISE_INSECURE environment variable. Defaults to true.
- **Enable the APIs first.** ERS and OpenAPI must be enabled in ISE (Administration → System → Settings → API Settings), otherwise the provider gets connection or 404 errors even with the right credentials. On newer ISE versions OpenAPI is enabled by default.
- **Use a dedicated account.** `admin` is fine in a lab; for anything real, create a service account with only the admin role the automation needs.

### Writing YAML with the Red Hat YAML extension

Since the YAML *is* the configuration, a good editor saves a lot of time. I use the [YAML extension by Red Hat](https://marketplace.visualstudio.com/items?itemName=redhat.vscode-yaml) from the VS Code Marketplace. Install it from the Extensions view (`Ctrl+Shift+X` / `Cmd+Shift+X`), search for **YAML**, and pick the one published by **Red Hat**.

[![](/assets/images/2026-12-10-vscode-yaml-extension.png)](/assets/images/2026-12-10-vscode-yaml-extension.png)

<!-- SCREENSHOT PLACEHOLDER — VS Code Extensions view showing "YAML" by Red Hat (redhat.vscode-yaml) installed -->

What it gives you for these files:

- **Syntax checking as you type.** A wrong indent, a missing colon or a tab character is underlined immediately, instead of showing up as a parse error during `tofu plan`.
- **Document outline and breadcrumbs.** The Outline pane and breadcrumb bar show where you are in the tree (`ise` → `network_access` → `authorization_rules`), which helps in the longer files.
- **Folding.** Collapse a whole policy set or user list to focus on one part.
- **Formatting.** Format Document (`Shift+Alt+F` / `Shift+Option+F`) keeps indentation consistent.
- **Hover and auto-completion.** If you associate a JSON schema with the files, the extension adds completion and hover help. Without one, it still validates plain YAML structure.

[![](/assets/images/2026-12-10-vscode-off-hover.png)](/assets/images/2026-12-10-vscode-off-hover.png)

On hover, it reveals the documentation and available options for the YAML key under the cursor, and it highlights the required elements.

[![](/assets/images/2026-12-10-vscode-on-hover.png)](/assets/images/2026-12-10-vscode-on-hover.png)

> **Tip:** the extension checks YAML syntax, not whether the values make sense to ISE. A misspelled group name is still valid YAML, so it will only fail when OpenTofu runs `tofu plan`.

### How the YAML files link together

This is the key concept. The four files are not four separate configurations — splitting them is purely for human readability.  They are all automatically merged together by OpenTofu when it processes the configuration.

``` zsh
❯ tree
.
├── data
│   ├── identity_management.nac.yaml
│   ├── network_access.nac.yaml
│   ├── system.nac.yaml
│   └── trust_sec.nac.yaml
└── main.tf
```

What matters is the top-level structure(combined view of all files):

```yaml
ise:
  identity_management: ...   # who the users and endpoints are
  network_access:     ...    # what happens when they authenticate
  trust_sec:          ...    # which SGT they get tagged with
  system:             ...    # supporting ISE system settings
  ...
```

On hover of the top-level `ise:` node in VS Code, you can see how all the files contribute to the combined structure.
![VS Code top-level view](/assets/images/2026-12-10-vscode-top-level.png)

### Code break down (identity_management.nac.yaml)

This file defines the **building blocks of identity**: 
- groups for endpoints, 
- groups for users, 
- and internal users.

[![](/assets/images/2026-12-10-yaml-identity-PCI.png)](/assets/images/2026-12-10-yaml-identity-PCI.png)

[![](/assets/images/2026-12-10-yaml-identity-groups.png)](/assets/images/2026-12-10-yaml-identity-groups.png)

{% highlight yaml linenos %}
ise:
  identity_management:
    endpoint_identity_groups:
      - name: PCI_Servers
        description: AutoPOD PCI Servers Group
    user_identity_groups:
      - name: Faculty
        description: AutoPOD SDA Faculty Group
        parent_group: NAC Group:NAC:IdentityGroups:User Identity Groups
      - name: Guest
        description: AutoPOD SDA Guest Group
        parent_group: NAC Group:NAC:IdentityGroups:User Identity Groups
      - name: Student
        description: AutoPOD SDA Student Group
        parent_group: NAC Group:NAC:IdentityGroups:User Identity Groups
{% endhighlight %}
  
**endpoint_identity_groups** — groups of *devices* (matched by MAC address, e.g. through MAB). **PCI_Servers** will be used later to match PCI servers authenticating by MAC.

**user_identity_groups** — groups of *people*. Faculty, Guest and Student are the three custom groups for this POD.

**parent_group** — the position of the group in the ISE identity group tree. The value is the full ISE path of the parent, so this places the group under the built-in **User Identity Groups** folder.

**user_identity_groups: - Faculty** is a **by-name reference** to the group defined a few lines above. Fiona and Fred land in **Faculty**, Sam and Stacey in **Student**.

**Note:** two users reference groups that are **not** in this file: **Employee** (emily, ethan) and **ALL_ACCOUNTS (default)** (dna). Both are built-in ISE groups, so the module can reference them without defining them. 

**password_id_store: Internal Users** tells ISE to authenticate against its local database, and **change_password: false** stops ISE forcing a password change at first login — handy for lab accounts.

Also worth noting: the **Guest** group is defined but no user is in it and no rule uses it. It's in the YAML as a placeholder — the YAML doesn't need everything to be linked.

Then the internal users:

{% highlight yaml linenos %}
    internal_users:
      - name: fiona
        description: AutoPOD Faculty User
        enabled: true
        password: Cisco!123
        change_password: false
        user_identity_groups:
          - Faculty
        password_id_store: Internal Users
{% endhighlight %}

Compare the screenshot with the VS Code YAML extension highlighting the internal users section, with all the possible elements expanded.

[![](/assets/images/2026-12-10-yaml-identity-users.png)](/assets/images/2026-12-10-yaml-identity-users.png)

[![](/assets/images/2026-12-10-yaml-identity-users-hover.png)](/assets/images/2026-12-10-yaml-identity-users-hover.png)

### Code break down (trust_sec.nac.yaml)

The smallest file, but it's the target of several references.

{% highlight yaml linenos %}
ise:
  trust_sec:
    matrix_mode: SINGLE_MATRIX
    security_groups:
      - name: SGT_Faculty
        description: CX AutoPOD SGT
        propagate_to_apic: false
        value: 16
      - name: SGT_Student
        description: CX AutoPOD SGT
        propagate_to_apic: false
        value: 17
{% endhighlight %}

[![](/assets/images/2026-12-10-yaml-trustsec.png)](/assets/images/2026-12-10-yaml-trustsec.png)

**security_groups** — the Security Group Tags (SGTs). **name** is what other files reference; **value** is the actual tag number carried in the SGT field of the packet (16 and 17 here). Pin the value explicitly: SGTs are enforced by number in the fabric, so you want them to be predictable and the same on every rebuild.

### Code break down (network_access.nac.yaml)

This is the largest file, and the one that ties everything together. It has two halves: **policy elements** (the building blocks) and **policy sets** (the rules that use them).

#### Part A: Authorization profiles

{% highlight yaml linenos %}
ise:
  network_access:
    policy_elements:
      authorization_profiles:
        - name: Prod
          description: AutoPod Prod
          vlan_name_id: Prod
          vlan_tag_id: 1
          access_type: ACCESS_ACCEPT
          profile_name: Cisco
        - name: EntWireless
          description: AutoPod EntWireless
          access_type: ACCESS_ACCEPT
          profile_name: Cisco
          advanced_attributes:
            - name: Airespace:Airespace-Interface-Name
              value: EntWireless
{% endhighlight %}

[![](/assets/images/2026-12-10-ise-authz-profiles.png)](/assets/images/2026-12-10-ise-authz-profiles.png)

[![](/assets/images/2026-12-10-ise-authz-profiles-1.png)](/assets/images/2026-12-10-ise-authz-profiles-1.png)

An authorization profile is "what ISE sends back to the switch or controller when it says yes". 
Four profiles:

| Profile | What it does |
|---|---|
| `Prod` | Puts the endpoint in the `Prod` VLAN |
| `Infra` | Puts the endpoint in the `Infra` VLAN |
| `GuestNet` | Puts the endpoint in the `GuestNet` VLAN |
| `EntWireless` | Sets the Airespace interface name to `EntWireless` (wireless) |

**vlan_name_id** — the VLAN *name* sent to the switch. In an SDA fabric, this matches the VN/IP pool name in Catalyst Center. **vlan_tag_id: 1** is the ISE VLAN-ID field and is paired with the name.

**access_type: ACCESS_ACCEPT** — the RADIUS result. Use **ACCESS_REJECT** to build a deny profile.

Below is a screenshot of the VS code hover view of the authorization profile with the YAML elements highlighted.

[![](/assets/images/2026-12-10-vscode-authz_profile-hover.png)](/assets/images/2026-12-10-vscode-authz_profile-hover.png)


#### Part B: the policy set and authorization rules

{% highlight yaml linenos %}
    policy_sets:
      - name: Default
        description: Default policy set
        service_name: Default Network Access
        state: enabled
        is_proxy: false
        authorization_rules:
          - name: Wired_Dot1x_Student_Prod_VLAN
            state: enabled
            profiles:
              - Prod
            security_group: SGT_Student
            condition:
              type: ConditionAndBlock
              is_negate: false
              children:
                - type: ConditionReference
                  is_negate: false
                  name: Wired_802.1X
                - type: ConditionAttributes
                  is_negate: false
                  dictionary_name: IdentityGroup
                  attribute_name: Name
                  operator: equals
                  attribute_value: User Identity Groups:Student
{% endhighlight %}

[![](/assets/images/2026-12-10-yaml-authz-rule.png)](/assets/images/2026-12-10-yaml-authz-rule.png)

[![](/assets/images/2026-12-10-yaml-authz-rule1.png)](/assets/images/2026-12-10-yaml-authz-rule1.png)

This single rule is where **all three files meet**. Read it as a sentence:

> *If the session is **Wired 802.1X** AND the user is in **User Identity Groups:Student**, then give them the **Prod** authorization profile and tag them with **SGT_Student**.*

Taking each key in turn:

**policy_sets → Default** — This is ISE's built-in **Default** policy set (**service_name: Default Network Access** is the allowed-protocols service it uses). I'm not adding a new policy set, just populating the default one with rules.

**authorization_rules** — an ordered list. **Order matters:** ISE evaluates rules top-to-bottom and the first match wins, and the module sets the rule rank from the position in the list. Re-order the YAML and the plan will show the rank changes.

**profiles: - Prod** — **Link #3**: reference by name to the authorization profile in Part A. It's a list because an ISE rule can return more than one profile.

**security_group: SGT_Student** — **Link #4**: reference by name to the SGT in **trust_sec.nac.yaml**. The comment in the file points to where it lives in ISE: *Work Centers → TrustSec → Components → Security Groups*.

**condition** — the matching logic, built as a tree:

- `ConditionAndBlock` — all of the **children** must be true (there's also an OR equivalent).
- `ConditionReference` — points at a **library condition** that already exists in ISE. **Wired_802.1X**, **Wireless_802.1X** and **Wired_MAB** are all built-in compound conditions.
- `ConditionAttributes` — an inline attribute test: dictionary **IdentityGroup**, attribute **Name**, operator **equals**, value **User Identity Groups:Student**.

### Code Break down (system.nac.yaml)
This defines a backup/export **repository** in ISE (Administration → System → Maintenance → Repository). Nothing references it — it's a standalone object.

{% highlight yaml linenos %}
ise:
  system:
    repositories:
      - name: Pod_FTP
        protocol: FTP
        path: /
        server_name: 10.66.54.23
        user_name: dna-11
        password: Cisco!123
{% endhighlight %}

[![](/assets/images/2026-12-10-ise-system.png)](/assets/images/2026-12-10-ise-system.png)

VS Code YAML extension highlighting the repository and protocol section, with all the possible elements expanded.
[![](/assets/images/2026-12-10-vscode-repo.png)](/assets/images/2026-12-10-vscode-repo.png)
[![](/assets/images/2026-12-10-vscode-repo-protocol.png)](/assets/images/2026-12-10-vscode-repo-protocol.png)

### Linking all the YAML files together visually

[![](/assets/images/2026-12-10-yaml-linking.png)](/assets/images/2026-12-10-yaml-linking.png)

### Running it

With the environment variables set:

```bash
tofu init      # downloads the ise, utils, local and time providers + the nac-ise module
tofu plan      # shows what will change in ISE
tofu apply     # pushes it
```

#### tofu init

[![](/assets/images/2026-12-10-tofu-init.png)](/assets/images/2026-12-10-tofu-init.png)

#### tofu plan

Output was too long to fit in a single screenshot, so it's split into top section.

[![](/assets/images/2026-12-10-tofu-plan-top.png)](/assets/images/2026-12-10-tofu-plan-top.png)

and bottom section.

[![](/assets/images/2026-12-10-tofu-plan-bottom.png)](/assets/images/2026-12-10-tofu-plan-bottom.png)

#### tofu apply

Output was too long to fit in a single screenshot, so it's split into top sections.
[![](/assets/images/2026-12-10-tofu-apply-top.png)](/assets/images/2026-12-10-tofu-apply-top.png)

and bottom section.

[![](/assets/images/2026-12-10-tofu-apply-bottom.png)](/assets/images/2026-12-10-tofu-apply-bottom.png)

### Lessons learned

- **Reference by name, and know where the name lives.** Everything links by string. Group names and SGT names must match exactly, including the `User Identity Groups:` / `Endpoint Identity Groups:` prefixes in conditions.
- **Define what you create, reference what exists.** Built-in objects (`Employee`, `ALL_ACCOUNTS (default)`, `Wired_802.1X`, `Wired_MAB`) don't need defining — but they must exist.
- **Order is configuration.** The list order of `authorization_rules` becomes the rule rank in ISE.
- **Start small.** Build identity first, then add TrustSec, then policy. Plan and apply at each step.

***

### Summary
The nac-ise module turns Cisco ISE configuration into a small set of readable YAML files. The workflow is simple:

1. **Describe** identity, TrustSec and policy in YAML — one branch per area of ISE.
2. **Link** them by name: users → groups, rules → profiles, rules → SGTs.
3. **Plan and apply** with OpenTofu — only the difference is pushed to ISE.

A huge thanks to the [Network-as-Code](https://netascode.cisco.com/) team for the [nac-ise](https://github.com/netascode/terraform-ise-nac-ise) module and the CiscoDevNet team for the [ISE provider](https://github.com/CiscoDevNet/terraform-provider-ise).

Please reach out if you have any questions or comments.<br>
<i class="fa-solid fa-envelope"></i>
<i class="fa-solid fa-heart fa-beat" style="--fa-beat-scale: 2.0;"></i>
