// node tests/check-events.js <AAC schedule JS> <AAC timers page JS> <output.lua>
// Run the generated Lua file from the addon directory with Lua or Fengari.
const fs = require('node:fs')
const assert = require('node:assert/strict')
process.env.TZ = 'America/New_York'
const [schedule, page, output] = process.argv.slice(2)
const read = file => fs.readFileSync(file, 'utf8')
const slots = [...read(schedule).matchAll(/date:"(\w+) (\d+):(\d+)",key:"[^"]+",name:"([^"]+)"/g)]
const game = [...read(page).matchAll(/name:"([^"]+)",key:"[^"]+",gameTimeHour:(\d+)/g)]
assert.equal(slots.length, 37)
assert.equal(game.length, 5)
const days = 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ')
const starts = new Map()
const samples = new Set()
// Use the runtime's timezone database independently of events.lua.
for (const [year, month, day] of [[2026,1,1],[2026,3,5],[2026,7,1],
    [2026,10,29],[2026,12,24],[2028,2,25]]) {
    // UTC midnight still belongs to the previous calendar date in New York.
    for (let i = -1; i < 16; i++) {
        const date = new Date(year, month - 1, day + i)
        const midnight = date.getTime() / 1000
        if (i >= 0 && i < 8) {
            samples.add(midnight)
            samples.add(Math.floor(midnight / 86400) * 86400)
        }
        for (const [, dow, h, m, raw] of slots) {
            if (dow !== 'Daily' && days[date.getDay()] !== dow) continue
            const name = raw.replace('Red Dragon/Kraken/Berserker (rand.)', 'RD/Kraken/Berserker (random)')
            const t = new Date(year, month - 1, day + i, +h, +m).getTime() / 1000
            if (!starts.has(name)) starts.set(name, new Set())
            starts.get(name).add(t)
            if (i >= 0 && i < 8) for (const delta of [-1, 0, 1]) samples.add(t + delta)
        }
    }
}
assert.equal(starts.size, 13)
const lua = [`local e = dofile("events.lua")
local function check(epoch, day, sec, minute, sub, expected)
    local d,s = e.splitEpoch(epoch)
    assert(d == day and s == sec, epoch)
    local rows = e.upcoming(d,s,minute,sub)
    assert(#rows == 18)
    local prev = 0
    for _,r in ipairs(rows) do
        assert(r.seconds >= prev and r.seconds > 0, "order " .. epoch)
        assert(expected[r.name] == r.seconds, epoch .. " " .. r.name .. " " .. r.seconds)
        expected[r.name] = nil
        prev = r.seconds
    end
    assert(next(expected) == nil)
end`]
const live = Date.parse('2026-12-25T10:50:05Z') / 1000
samples.add(live)
let index = 0
for (const t of samples) {
    const elapsed = t === live ? 14400 - 2391 : (index++ * 137) % 14400
    const expected = {}
    for (const [name, times] of starts) {
        expected[name] = Math.min(...[...times].filter(v => v > t)) - t
        assert(expected[name] <= 169 * 3600)
    }
    for (const [,name,h] of game) expected[name] = (+h * 600 - elapsed + 14400) % 14400 || 14400
    if (t === live) console.log(Object.entries(expected).sort((a,b) => a[1]-b[1]))
    const fields = Object.entries(expected).map(([k,v]) => '["'+k+'"]='+v)
    lua.push(`check("${t}",${Math.floor(t/86400)},${t%86400},${Math.floor(elapsed/10)},${elapsed%10},{${fields}})`)
}
lua.push(`print("OK: ${samples.size} snapshots, ${samples.size * 18} timers")`)
const hours = game.map(([,name,h]) => '["'+name+'"]='+(+h * 600))
lua.push(`local starts = {${hours}}
for second = 0, 14399 do
    local rows = e.upcoming(20812, second, math.floor(second/10), second%10)
    local checked = 0
    for _, row in ipairs(rows) do
        local start = starts[row.name]
        if start then
            if start <= second then start = start + 14400 end
            assert(row.seconds == start - second, row.name .. " " .. second)
            checked = checked + 1
        end
    end
    assert(checked == 5)
end
print("OK: full game day, 72000 timers")`)
fs.writeFileSync(output, lua.join('\n'))
