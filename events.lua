-- https://aa-classic.com/timers, America/New_York. Sunday = 0.
local schedule = {
    {"Kraken", "1 13:30", "3 21:30", "6 16:30"},
    {"Red Dragon", "1 21:30", "3 13:30", "5 17:30"},
    {"Berserker", "0 15:30"},
    {"Leviathan", "1 14:00", "3 14:00", "6 14:00"},
    {"RD/Kraken/Berserker (random)", "6 05:00"},
    {"Mistmerrow", "* 10:00", "* 15:00", "* 21:00"},
    {"Halcyona", "* 04:30", "* 12:30", "* 22:00"},
    {"Luscas", "* 14:00", "* 20:00"},
    {"Freedich Gold Trader", "* 10:30", "* 18:30"},
    {"Veroe Harvest Festival", "2 15:30", "2 19:30", "4 15:30", "4 19:30", "6 15:30", "6 19:30"},
    {"Abyssal Attack", "2 20:00", "4 20:00", "6 16:00"},
    {"Supplying the Settlers", "1 14:30", "1 22:00", "3 14:30", "3 22:00", "0 14:30", "0 22:00"},
    {"Delphinad Ghost Ship", "* 14:15"},
}
local game = {
    {"Grimghast Rift", 0}, {"Jola/Meina/Glenn", 6}, {"Crimson Rift", 12},
    {"Sungold Crimson Rift", 18}, {"Hasla Rift", 18},
}

local function weekday(day)
    return (day + 4) % 7 -- Unix epoch was Thursday
end

-- All scheduled starts are after 03:00. Use the offset on the event
-- date, including when a DST change falls between now and the start.
local function offset(day)
    local year = 1970
    local jan = 0
    while true do
        local leap = year % 4 == 0 and (year % 100 ~= 0 or year % 400 == 0)
        local nextJan = jan + (leap and 366 or 365)
        if day < nextJan then
            local march8 = nextJan - 299
            local nov1 = nextJan - 61
            local spring = march8 + (-weekday(march8)) % 7
            local fall = nov1 + (-weekday(nov1)) % 7
            return (day >= spring and day < fall) and 4 or 5
        end
        year, jan = year + 1, nextJan
    end
end

-- AAC Lua rounds 10-digit numbers to multiples of 128. Split the epoch
-- string before conversion and keep all arithmetic relative to today.
local function splitEpoch(value)
    local digits = tostring(value)
    if not digits:match("^%d%d%d%d%d%d%d%d%d%d$") then return end
    local prefix = tonumber(digits:sub(1, 6))
    local rest = (prefix % 864) * 10000 + tonumber(digits:sub(7))
    return math.floor(prefix / 864) * 100 + math.floor(rest / 86400), rest % 86400
end

local function upcoming(utcDay, now, gameMinute, gameSecond)
    local rows, offsets = {}, {}
    local function start(day, hour, minute)
        offsets[day] = offsets[day] or offset(day)
        return (day - utcDay) * 86400 + (hour + offsets[day]) * 3600 + minute * 60
    end
    local today = utcDay + math.floor((now - 5 * 3600) / 86400)
    for _, event in ipairs(schedule) do
        local best = math.huge
        for i = 2, #event do
            local dow, h, m = event[i]:match("^(.) (%d%d):(%d%d)$")
            local day = today + (dow == "*" and 0 or (tonumber(dow) - weekday(today)) % 7)
            local time = start(day, tonumber(h), tonumber(m))
            if time <= now then
                time = start(day + (dow == "*" and 1 or 7), tonumber(h), tonumber(m))
            end
            best = math.min(best, time - now)
        end
        rows[#rows + 1] = {name = event[1], seconds = best}
    end
    if gameMinute then
        for _, event in ipairs(game) do
            local minutes = (event[2] * 60 - gameMinute - 1) % 1440 + 1
            rows[#rows + 1] = {name = event[1], seconds = minutes * 10 - gameSecond}
        end
    end
    table.sort(rows, function(a, b)
        if a.seconds == b.seconds then return a.name < b.name end
        return a.seconds < b.seconds
    end)
    return rows
end

return {upcoming = upcoming, splitEpoch = splitEpoch, count = #schedule + #game}
