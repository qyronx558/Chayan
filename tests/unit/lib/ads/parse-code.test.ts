import { describe, expect, it } from "vitest"
import { parseAdCode } from "@/lib/ads/parse-code"

const KEY = "0df385f26f83dae089d3a7446a53ea39"
const bannerCode = (key = KEY) => `<script>
  atOptions = { 'key' : '${key}', 'format' : 'iframe', 'height' : 600, 'width' : 160, 'params' : {} };
</script>
<script src="https://bauval.org/22/${key}"></script>`

describe("parseAdCode", () => {
  it("reads a banner", () => {
    expect(parseAdCode(bannerCode())).toEqual({ ok: true, unit: { type: "banner", key: KEY, src: `https://bauval.org/22/${KEY}`, width: 160, height: 600 } })
  })

  it("reads a native banner, also with a protocol-relative address", () => {
    const code = `<script async="async" data-cfasync="false" src="//bauval.org/${KEY}/invoke.js"></script><div id="container-${KEY}"></div>`
    expect(parseAdCode(code)).toEqual({ ok: true, unit: { type: "native", key: KEY, src: `https://bauval.org/${KEY}/invoke.js` } })
  })

  it.each([
    ["nothing useful", "hello"],
    ["a social bar or popunder", `<script src="https://bauval.org/14/${KEY}"></script>`],
    ["a key that is not a key", bannerCode("abc")],
    ["a script from a javascript: address", `<script src="javascript:alert(1)"></script>`],
  ])("refuses %s", (_name, code) => expect(parseAdCode(code).ok).toBe(false))
})
