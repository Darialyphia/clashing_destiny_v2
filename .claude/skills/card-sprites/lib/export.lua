-- builds a sprite from rendered frames, saves it, and exports its sheet the way the game loads them
-- params: frames (a file of "T <tag> <count>" lines, each followed by that many frames), palette, size, out
local params = app.params
local size = tonumber(params.size)

local colors = {}
for letter, hex in params.palette:gmatch("(.)=(%x%x%x%x%x%x)") do
  local channel = function(at) return tonumber(hex:sub(at, at + 1), 16) end
  colors[letter] = app.pixelColor.rgba(channel(1), channel(3), channel(5), 255)
end

local sprite = Sprite(size, size, ColorMode.RGB)
local layer = sprite.layers[1]
layer.name = "Layer 1"

local count = 0
local tags = {}
for line in io.lines(params.frames) do
  line = line:gsub("\r", "")
  local name, length = line:match("^T (%a+) (%d+)$")
  if name then
    tags[#tags + 1] = { name = name, from = count + 1, to = count + tonumber(length) }
  elseif #line == size * size then
    count = count + 1
    if count > 1 then sprite:newEmptyFrame(count) end
    sprite.frames[count].duration = 0.064
    local image = Image(size, size, ColorMode.RGB)
    for i = 1, #line do
      local letter = line:sub(i, i)
      if letter ~= "." then
        assert(colors[letter], "unknown color " .. letter)
        image:drawPixel((i - 1) % size, (i - 1) // size, colors[letter])
      end
    end
    if layer:cel(count) then sprite:deleteCel(layer:cel(count)) end
    sprite:newCel(layer, count, image, Point(0, 0))
  end
end
for _, tag in ipairs(tags) do
  local created = sprite:newTag(tag.from, tag.to)
  created.name = tag.name
  created.color = Color { r = 0, g = 0, b = 0, a = 255 }
end

sprite:saveAs(params.out .. ".aseprite")
app.activeSprite = sprite
app.command.ExportSpriteSheet {
  ui = false,
  askOverwrite = false,
  type = SpriteSheetType.HORIZONTAL,
  textureFilename = params.out .. ".png",
  dataFilename = params.out .. ".json",
  dataFormat = SpriteSheetDataFormat.JSON_ARRAY,
  filenameFormat = "{tag}-{tagframe}",
  listLayers = true,
  listTags = true,
  listSlices = true
}
