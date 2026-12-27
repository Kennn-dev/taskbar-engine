// nhưng chữ của những ngày sau sẽ đổi. Mỗi chữ 4-7 chữ cái, tối đa một khoảng trắng; test kiểm việc này.
(function () {
  "use strict";
  const vi = `
cà phê|đồ uống
bánh mì|món ăn sáng
mặt trời|trên cao
bầu trời|nhìn lên
biển cả|rất rộng
ngọn núi|muốn leo
cơn mưa|mang theo ô
cầu vồng|sau cơn mưa
đám mây|trên trời
ngôi sao|ban đêm
gió mùa|thời tiết
nắng ấm|thời tiết
mùa xuân|bốn mùa
mùa thu|bốn mùa
bông sen|loài hoa
hoa mai|ngày Tết
hoa đào|ngày Tết
cây tre|hàng rào làng
lá phong|đỏ rực
cỏ dại|mọc khắp nơi
con mèo|thú nuôi
chó con|thú nuôi
con voi|to lớn
con hổ|chúa rừng
con cua|đi ngang
cá heo|biết nhào lộn
cá voi|to nhất biển
con ong|làm mật
chim sẻ|bé xíu
đà điểu|chạy nhanh
con rùa|chậm rãi
thỏ ngọc|trên cung trăng
con trâu|đi cày
con vịt|kêu cạp cạp
gà trống|báo thức
phở bò|món nước
bún chả|món Hà Nội
bún bò|món Huế
cơm tấm|món Sài Gòn
nem rán|món cuốn
gỏi cuốn|món cuốn
bánh xèo|món chiên
chè đậu|món ngọt
xôi gấc|màu đỏ
nước mắm|gia vị
hạt tiêu|gia vị
tỏi ớt|gia vị
trà đá|vỉa hè
sữa chua|đồ lạnh
kem dừa|đồ lạnh
mì gói|ăn khuya
trái cam|hoa quả
quả xoài|hoa quả
dưa hấu|hoa quả
măng cụt|hoa quả
quả bơ|sinh tố
dừa xiêm|có nước
xe đạp|hai bánh
xe máy|hai bánh
xe buýt|đi chung
tàu hỏa|trên ray
tàu ngầm|dưới biển
máy bay|trên mây
con đò|qua sông
cầu gỗ|bắc qua
ngã tư|đèn đỏ
vỉa hè|người đi bộ
chợ nổi|miền Tây
hồ Gươm|ở Hà Nội
phố cổ|nhà san sát
đảo xa|ngoài khơi
bãi cát|ven biển
rừng già|nhiều cây
hang đá|tối om
làng quê|yên bình
đồng lúa|vàng ươm
giếng cổ|múc nước
mái ngói|trên nhà
cửa sổ|đón gió
căn bếp|nấu ăn
ban công|trồng cây
gối ôm|đi ngủ
đèn dầu|ngày xưa
đèn lồng|Hội An
nến thơm|dễ chịu
chổi rơm|quét nhà
ấm trà|rót ra
bát đũa|bữa cơm
nồi đất|kho cá
cái ô|trời mưa
nón lá|che nắng
áo dài|trang phục
khăn len|giữ ấm
đôi giày|ở chân
guốc mộc|lóc cóc
túi vải|mang theo
đồng hồ|xem giờ
cái kéo|cắt giấy
kim chỉ|khâu vá
bút chì|có tẩy
bút lông|thư pháp
mực tàu|viết chữ
báo giấy|tin tức
lá thư|gửi đi
con tem|dán phong bì
bưu điện|gửi thư
máy ảnh|lưu lại
máy tính|đang dùng
bàn phím|gõ gõ
màn hình|nhìn vào
tai nghe|bật nhạc
bản đồ|tìm đường
la bàn|chỉ hướng
kính lúp|phóng to
đàn bầu|một dây
sáo trúc|thổi
bài hát|ngân nga
điệu múa|uyển chuyển
rạp phim|bỏng ngô
múa rối|trên nước
tranh vẽ|treo tường
cờ vua|chiếu tướng
bóng đá|vào lưới
cầu lông|hai vợt
bơi lội|dưới nước
nhảy dây|đếm nhịp
thả diều|cần có gió
trốn tìm|năm mười
đu quay|vòng tròn
bập bênh|lên xuống
hội chợ|đông vui
ngày Tết|đầu năm
lì xì|phong bao đỏ
pháo hoa|sáng trời
quà tặng|mở ra
gia đình|người thân
bà ngoại|người thân
em bé|mới biết đi
bạn bè|cùng chơi
hàng xóm|cạnh nhà
thầy cô|ở trường
thợ mộc|làm bàn ghế
thợ rèn|đập sắt
bác sĩ|khám bệnh
đầu bếp|nấu ăn
ngư dân|ra khơi
nông dân|ra đồng
phi công|lái
thợ in|nghề này đây
nụ cười|trên môi
giấc mơ|khi ngủ
niềm vui|cảm xúc
bình yên|cảm xúc
hy vọng|đừng mất
may mắn|cỏ bốn lá
kiên trì|từng ngày
dũng cảm|không sợ
tò mò|muốn biết
bí mật|suỵt
câu đố|đang giải
cổ tích|ngày xưa
kho báu|đi tìm
phép màu|kỳ lạ
tên lửa|bay lên
mặt nạ|che đi
con rối|có dây
lâu đài|vua ở
hải tặc|cướp biển
rồng đất|huyền thoại
`;
  const en = `
coffee|morning drink
bread|bakery
sunrise|early
rainbow|after rain
thunder|loud sky
river|it runs
island|water around
desert|dry place
forest|many trees
glacier|slow ice
meadow|grassy
canyon|deep cut
volcano|hot top
breeze|soft wind
blossom|spring
maple|leaf
willow|weeping tree
orchid|flower
tulip|flower
daisy|flower
kitten|small pet
puppy|small pet
rabbit|long ears
turtle|slow walker
dolphin|clever swimmer
penguin|well dressed
giraffe|tall
octopus|eight arms
sparrow|small bird
lobster|has claws
beetle|insect
spider|eight legs
badger|striped face
otter|floats
walrus|tusks
camel|humps
parrot|talks back
pancake|flat food
waffle|has squares
noodle|long food
cheese|from milk
butter|spread it
pepper|makes you sneeze
ginger|spicy root
cookie|with milk
muffin|small cake
pickle|sour
honey|sweet
mango|fruit
cherry|fruit
papaya|fruit
lemon|sour
apricot|fruit
walnut|crack it
pumpkin|carve it
carrot|orange root
spinach|green leaves
bicycle|two wheels
scooter|two wheels
tractor|on a farm
rocket|goes up
balloon|goes up
ferry|crosses water
canoe|paddle it
anchor|keeps a ship
harbor|ships rest
bridge|gets you over
station|trains stop
airport|gates
village|small place
castle|has towers
cottage|small house
kitchen|room
balcony|outside, upstairs
chimney|smoke leaves
window|see through
pillow|for sleep
blanket|for warmth
candle|melts
lantern|carry light
teapot|short and stout
kettle|whistles
basket|woven
ladder|rungs
hammer|hits nails
needle|has an eye
thread|sewing
button|on a shirt
pocket|holds things
jacket|wear it
mitten|warm hand
scarf|around the neck
sandal|summer shoe
glasses|to see
compass|points north
atlas|book of maps
pencil|can be erased
eraser|undo
paper|made of pulp
letter|you move these
stamp|on an envelope
postman|brings mail
camera|say cheese
laptop|folding computer
screen|look at it
guitar|six strings
violin|with a bow
trumpet|brass
piano|black and white
drummer|keeps the beat
melody|you hum it
theater|curtain up
puppet|on strings
circus|big tent
museum|old things
library|quiet please
puzzle|this
riddle|answer me
chess|checkmate
soccer|goal
tennis|love is zero
kite|needs wind
marble|glass ball
swing|back and forth
picnic|lunch outside
holiday|day off
present|unwrap it
wizard|casts spells
dragon|breathes fire
pirate|arrr
mermaid|half fish
unicorn|one horn
knight|in armor
robot|beep
planet|orbits
comet|has a tail
galaxy|many stars
eclipse|dark at noon
teacher|at school
doctor|makes you well
farmer|grows food
baker|up early
sailor|at sea
painter|with a brush
printer|this trade
friend|by your side
courage|be brave
wonder|wow
secret|shh
promise|keep it
journey|step by step
`;
  const read = (text) =>
    text
      .trim()
      .split("\n")
      .map((line) => line.split("|"))
      .map(([word, hint]) => ({ word: word.normalize("NFC").toUpperCase(), hint }));

  globalThis.PressWords = { vi: read(vi), en: read(en) };
})();
