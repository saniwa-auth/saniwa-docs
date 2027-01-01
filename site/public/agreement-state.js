export const inputs = ["same", "different"].flatMap((client) =>
  ["unused", "used"].flatMap((code) =>
    ["valid", "expired"].map((lifetime) => ({ client, code, lifetime }))));

const ruleOf = ({ client, code, lifetime }) => {
  if (client === "different") return "client";
  if (code === "used") return "code";
  return lifetime === "expired" ? "lifetime" : "otherwise";
};

export const Decision = {
  definition: { client: "reject", code: "report_replay", lifetime: "reject", otherwise: "redeem" },
  withFault: (rule) => (rule === "none" ? Decision.definition : { ...Decision.definition, [rule]: "redeem" }),
};

export const compare = (implementation) => inputs.map((input) => {
  const rule = ruleOf(input);
  const expected = Decision.definition[rule];
  const actual = implementation[rule];
  return { rule, expected, actual, agrees: expected === actual };
});
