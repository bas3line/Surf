import { compareCode } from "../runners/code"
import type { ComparisonResult } from "../types"

const TS_JSON_PARSE = `
const data = '{"users":[{"id":1,"name":"John","email":"john@example.com","roles":["admin","user"]},{"id":2,"name":"Jane","email":"jane@example.com","roles":["user"]}],"meta":{"total":2,"page":1}}'
for (let i = 0; i < 10000; i++) {
  JSON.parse(data)
}
`

const PY_JSON_PARSE = `
import json
data = '{"users":[{"id":1,"name":"John","email":"john@example.com","roles":["admin","user"]},{"id":2,"name":"Jane","email":"jane@example.com","roles":["user"]}],"meta":{"total":2,"page":1}}'
for i in range(10000):
    json.loads(data)
`

const TS_JSON_STRINGIFY = `
const obj = {users:[{id:1,name:"John",email:"john@example.com",roles:["admin","user"]},{id:2,name:"Jane",email:"jane@example.com",roles:["user"]}],meta:{total:2,page:1}}
for (let i = 0; i < 10000; i++) {
  JSON.stringify(obj)
}
`

const PY_JSON_STRINGIFY = `
import json
obj = {"users":[{"id":1,"name":"John","email":"john@example.com","roles":["admin","user"]},{"id":2,"name":"Jane","email":"jane@example.com","roles":["user"]}],"meta":{"total":2,"page":1}}
for i in range(10000):
    json.dumps(obj)
`

export async function runJsonBenchmarks(): Promise<ComparisonResult[]> {
  const results: ComparisonResult[] = []

  const parse = await compareCode("JSON Parse (10K)", TS_JSON_PARSE, PY_JSON_PARSE, 20)
  results.push({
    benchmark: "JSON Parse",
    tsResult: parse.ts,
    pyResult: parse.py,
    winner: parse.ts.avgMs < parse.py.avgMs ? "ts" : "py",
    speedupFactor: parse.py.avgMs / parse.ts.avgMs,
  })

  const stringify = await compareCode("JSON Stringify (10K)", TS_JSON_STRINGIFY, PY_JSON_STRINGIFY, 20)
  results.push({
    benchmark: "JSON Stringify",
    tsResult: stringify.ts,
    pyResult: stringify.py,
    winner: stringify.ts.avgMs < stringify.py.avgMs ? "ts" : "py",
    speedupFactor: stringify.py.avgMs / stringify.ts.avgMs,
  })

  return results
}

