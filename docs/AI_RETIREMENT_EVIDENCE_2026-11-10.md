# Official Anthropic lifecycle evidence — 10 November 2026

Source: https://platform.claude.com/docs/en/about-claude/model-deprecations

| Requested model     | Official API entry           | State                  | Date meaning                                                    |
| ------------------- | ---------------------------- | ---------------------- | --------------------------------------------------------------- |
| `claude-sonnet-4-5` | `claude-sonnet-4-5-20250929` | Deprecated 30 Sep 2026 | **Retires 30 Nov 2026**                                         |
| `claude-sonnet-5-5` | `claude-sonnet-5-5`          | Active                 | **Not sooner than 28 Sep 2027**; exact retirement not announced |

The official 30 September deprecation announcement recommends Sonnet 5.5 as the replacement for 4.5. No prompt/model is changed by this evidence record. V1 and v3 both still use Sonnet 4.5 and have identical body MD5 `c348e27814ea6f9c616e9f44cf29d25f`.

The prior gateway Sonnet 5 date **not sooner than 30 Jun 2027** is a different model and is not the Sonnet 5.5 date. An earliest bound must never be stored/displayed as an exact hard retirement deadline.

## Pending settings work

The current retirement configuration row is absent. The older combined QA SQL remains unapplied. Do not apply that package merely to fill these dates.

A final configuration proposal must retain lifecycle kind/source alongside dates and teach server retirement alerts to distinguish a firm deadline, earliest bound, and unannounced date; it needs captured function/settings rollback, a fresh backup timestamp, isolated tests, and exact SQL go. No database retirement value is changed here. The documentation above fills the verified evidence without making a false deadline.

## Price evidence for offline comparison

https://platform.claude.com/docs/en/about-claude/pricing lists standard Sonnet 4.5 input at **$3/million tokens** and output at **$15/million tokens**, distinct from Batch discounts and cache pricing. The offline runner uses ordinary messages without cache directives; its USD value is estimated token spend, not an invoice or recovered money.
