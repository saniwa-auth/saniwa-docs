const freeze = Object.freeze;

const slotOf = (requirements, implementations) => freeze({ requirements: freeze(requirements), implementations: freeze(implementations) });

const catalog = freeze({
  storage: slotOf(["atomic", "issuance"], { postgresql: null, dynamodb: null, unguarded: "atomic", no_expiry: "issuance" }),
  authentication: slotOf(["auth_time", "max_age"], { passkeys: null, passwords: null, no_auth_time: "auth_time", skips_reauthentication: "max_age" }),
  interface: slotOf(["prompt_none", "consent"], { server_rendering: null, single_page: null, always_login: "prompt_none", skips_consent: "consent" }),
});

export const kindNames = freeze(Object.keys(catalog));

export const Plugin = freeze({
  requirements: (kind) => catalog[kind].requirements,
  implementations: (kind) => freeze(Object.keys(catalog[kind].implementations)),
  check: (kind, implementation) => {
    const unmet = catalog[kind].implementations[implementation];
    const results = catalog[kind].requirements.map((requirement) => freeze({ requirement, met: requirement !== unmet }));
    return freeze({ accepted: unmet === null, unmet, results: freeze(results) });
  },
});

const sessionOf = (kind, chosen) => freeze({ kind, chosen: freeze(chosen) });

export const Session = freeze({
  initial: () => sessionOf(kindNames[0], Object.fromEntries(kindNames.map((kind) => [kind, Plugin.implementations(kind)[0]]))),
  select: (session, kind) => sessionOf(kind, { ...session.chosen }),
  choose: (session, kind, implementation) => sessionOf(kind, { ...session.chosen, [kind]: implementation }),
  connected: (session, kind) => (Plugin.check(kind, session.chosen[kind]).accepted ? session.chosen[kind] : null),
});

export const demonstration = freeze(
  [
    ["storage", "unguarded"],
    ["storage", "postgresql"],
    ["authentication", "skips_reauthentication"],
    ["authentication", "passkeys"],
    ["interface", "always_login"],
    ["interface", "server_rendering"],
  ].map(([kind, implementation]) => freeze({ kind, implementation })),
);
