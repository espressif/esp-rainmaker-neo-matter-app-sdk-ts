# `src/mapping` — RainMaker Neo ↔ Matter mapping, runtime form

Interpreter for the mapping's runtime JSON (`rmng_matter_mapping.runtime.json`, generated from
`mapping/lib` — see `mapping/SOURCE` for provenance; regenerate with the mapping repo's
`gen_mapping_table.py --profile all --output-runtime`).

| File            | Role                                                                                                                                          |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `types.ts`      | Runtime JSON types. Device-type specifics are data; only primitives are code.                                                                 |
| `transforms.ts` | Scalar transforms with C integer semantics (bit-exact with firmware and the Python reference).                                                |
| `color.ts`      | `hsv_xy` composite conversion (Q15 sRGB/D65).                                                                                                 |
| `runtime.ts`    | `parseRuntimeMapping` (format tag + `requires` negotiation), bundled mapping, lookups, value translation.                                     |
| `raise.ts`      | Raising engine: discovered endpoint tree → derived node config + binding table.                                                               |
| `bindings.ts`   | Value translation for a bound param: writes → `write_as` commands or attribute writes, attribute reports → param updates, subscription paths. |

## Raising

```ts
const input = raisingInputFromEndpointTree(matterMeta); // native confirm / topology walk / cloud payload
const { config, bindings, unmapped } = raiseNodeConfig(input);
// config:   { data_model: "default", origin: { type: "derived", source: "matter", mapping_version }, info, devices, services: [] }
// bindings: per param → endpoint, cluster, attribute(s), capability or composite — for value translation and control
// unmapped: server clusters no vocabulary covered (future mapping entries)
```

Matching is two-level (device type first, then capabilities): a Matter device type on the endpoint selects the mapping's
rule (params in rule order, then any other present capability); otherwise capabilities match
cluster by cluster on `esp.device.other`. Feature-gated entries (CT, HS, XY) need evidence — a
FeatureMap or an AttributeList — and are skipped without it. Composites raise params the scalar
path cannot reach (an XY-only light still gets Hue/Saturation). Ids are stable: device
`<defaults.id>-EP<n>`, param `defaults.id`; the node-scoped Name lands on single-device nodes only.

Golden vectors (`mapping/vectors`) pin every transform; `__tests__/mapping` asserts them.

## Reading a derived config back

`ESPRMNeoMatterNode.fromDerivedNodeConfig(config, ctx, tree?)` builds the node from a stored
derived config: devices/params are the config's own (native wire shape), each param carries a
`binding` recovered through the mapping (`bindingsFromDerivedConfig`; exact when an endpoint tree
is supplied, else `rebindFromTopology()` after a topology walk), and control rides `matter_local`:
`bindings.ts` turns param writes into `write_as` commands or attribute writes and attribute reports
into param updates (composites resolve from the node's attribute cache). `GetNodesWithDetails`
dispatches on `isDerivedNodeConfig`. The in-memory `config.data_model` is the Matter marker so the
base SDK keeps the node shadowless; `node.derivedConfig` is the stored form.
