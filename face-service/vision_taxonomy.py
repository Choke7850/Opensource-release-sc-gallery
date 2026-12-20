# ==============================================================================
# SC Gallery Open-Source / Source-Available Edition
# Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) - ToolsCenter
# License: PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)
# Repository: https://github.com/Choke7850/Opensource-release-sc-gallery
# Commercial Licensing & Inquiries:
#   Email: choke16614@gmail.com | toolscenter.co@gmail.com
#   Web: https://www.toolscenter.co | https://www.toolscenter.site
#   Fastwork: https://fastwork.com/user/tool
#   Instagram: https://www.instagram.com/choke7850 | https://www.instagram.com/toolscenter.site
#   GitHub: https://github.com/Choke7850
# ==============================================================================
"""
Fine-Grained School & Event Vision Taxonomy (v3_granular_300)
=============================================================
- 185+ Curated fine-grained primary categories grouped into 15 macro-groups
- 120+ Dynamic Open-Vocabulary auto-discovered categories for niche / unexpected contexts
- 10 Color & lighting helper tags (used for search tags only; never steal primary_category)
Total: 315+ distinct bilingual Thai + English zero-shot concepts for Multilingual SigLIP.
"""

from typing import List, Tuple

TAXONOMY_VERSION = "v3_granular_300"

# Each tuple: (thai_tag, primary_category, macro_group, bilingual_siglip_prompt)
CURATED_TAXONOMY: List[Tuple[str, str, str, str]] = [
    # =========================================================================
    # 1. กีฬาและกรีฑา (Sports & Athletics — 26 categories)
    # =========================================================================
    ("วิ่งแข่งลู่วิ่ง / กรีฑา", "วิ่งแข่งและกรีฑา", "กีฬาและกรีฑา", "athletes sprinting running track race on running track lanes stadium วิ่งแข่งกรีฑาลู่วิ่ง"),
    ("วิ่งผลัด / ส่งไม้ผลัด", "วิ่งผลัด", "กีฬาและกรีฑา", "relay race runners passing baton running on track วิ่งผลัดส่งไม้ผลัด"),
    ("กระโดดสูง / กระโดดไกล", "กระโดดสูงและกระโดดไกล", "กีฬาและกรีฑา", "track and field long jump sand pit or high jump bar athletics กระโดดไกลกระโดดสูง"),
    ("ฟุตบอลสนามใหญ่", "ฟุตบอลสนามใหญ่", "กีฬาและกรีฑา", "students playing outdoor grass field football soccer match kicking ball ฟุตบอลสนามหญ้า"),
    ("ฟุตซอลในร่ม", "ฟุตซอลในร่ม", "กีฬาและกรีฑา", "students playing indoor futsal hard court soccer match goalkeeper ฟุตซอลในร่ม"),
    ("ผู้รักษาประตู / เซฟลูกยิง", "ผู้รักษาประตูฟุตบอล", "กีฬาและกรีฑา", "football soccer goalkeeper gloves diving catching ball in goal net ผู้รักษาประตูเซฟบอล"),
    ("บาสเกตบอล", "บาสเกตบอล", "กีฬาและกรีฑา", "students playing basketball dribbling shooting hoop basketball court เล่นบาสเกตบอล"),
    ("วอลเลย์บอล", "วอลเลย์บอล", "กีฬาและกรีฑา", "students playing volleyball spiking jumping over net court เล่นวอลเลย์บอล"),
    ("เซปักตะกร้อ", "เซปักตะกร้อ", "กีฬาและกรีฑา", "Thai sepak takraw rattan ball acrobatic kick over net court เซปักตะกร้อ"),
    ("แบดมินตัน", "แบดมินตัน", "กีฬาและกรีฑา", "students playing badminton holding racket shuttlecock indoor court เล่นแบดมินตัน"),
    ("ปิงปอง / เทเบิลเทนนิส", "เทเบิลเทนนิสและปิงปอง", "กีฬาและกรีฑา", "students playing table tennis ping pong paddle table indoor ปิงปองเทเบิลเทนนิส"),
    ("แชร์บอล", "แชร์บอล", "กีฬาและกรีฑา", "Thai chairball school sport shooting ball into basket held on chair แชร์บอล"),
    ("เปตอง", "เปตอง", "กีฬาและกรีฑา", "students playing petanque throwing metal boules balls on gravel ground เปตอง"),
    ("ชักเย่อ", "กีฬาชักเย่อ", "กีฬาและกรีฑา", "students pulling thick rope tug of war outdoor competition team กีฬาชักเย่อดึงเชือก"),
    ("วิ่งกระสอบ / กีฬาพื้นบ้าน", "กีฬาพื้นบ้านและเกมกีฬา", "กีฬาและกรีฑา", "fun school traditional outdoor games sack race three legged race relay กีฬาพื้นบ้านวิ่งกระสอบ"),
    ("ว่ายน้ำ / กีฬาทางน้ำ", "ว่ายน้ำและกีฬาทางน้ำ", "กีฬาและกรีฑา", "students swimming pool race goggles swim cap splashing water ว่ายน้ำสระว่ายน้ำ"),
    ("อีสปอร์ต / แข่งขันเกม", "อีสปอร์ตและแข่งขันเกม", "กีฬาและกรีฑา", "esports mobile or PC gaming tournament players headphones screens อีสปอร์ตแข่งเกม"),
    ("หมากรุก / กีฬาในร่ม", "หมากรุกและกีฬาบอร์ด", "กีฬาและกรีฑา", "students playing chess checkers board game tournament desk หมากรุกหมากฮอส"),
    ("เทควันโด / ศิลปะการต่อสู้", "ศิลปะการต่อสู้และเทควันโด", "กีฬาและกรีฑา", "martial arts taekwondo karate muay thai sparring kicking uniform เทควันโดมวยไทย"),
    ("ปั่นจักรยาน / กีฬาล้อ", "ปั่นจักรยานและกีฬากลางแจ้ง", "กีฬาและกรีฑา", "cycling bicycle race helmet outdoor sports event ปั่นจักรยาน"),
    ("วอร์มอัพ / ยืดเหยียดกล้ามเนื้อ", "วอร์มอัพและฝึกซ้อม", "กีฬาและกรีฑา", "athletes warming up stretching exercising on sports field before match วอร์มอัพยืดเส้น"),
    ("นักกีฬาพักข้างสนาม / วางแผน", "นักกีฬาพักข้างสนามและโค้ช", "กีฬาและกรีฑา", "sports team huddle bench drinking water coach giving strategy sideline พักข้างสนามโค้ชวางแผน"),
    ("กรรมการและผู้ตัดสินกีฬา", "กรรมการและผู้ตัดสิน", "กีฬาและกรีฑา", "sports referee blowing whistle stopwatch clipboard officiating match กรรมการตัดสินกีฬา"),
    ("ตารางคะแนน / ป้ายผลการแข่ง", "ตารางคะแนนและป้ายสนาม", "กีฬาและกรีฑา", "sports scoreboard tally board match schedule bracket display ตารางคะแนนผลแข่ง"),
    ("หน่วยปฐมพยาบาล / ห้องพยาบาล", "หน่วยปฐมพยาบาล", "กีฬาและกรีฑา", "first aid medical station red cross volunteer caring for athlete หน่วยปฐมพยาบาล"),
    ("บรรยากาศสนามกีฬาสี", "บรรยากาศสนามกีฬาสี", "กีฬาและกรีฑา", "wide school sports day stadium track field colorful tents jerseys บรรยากาศสนามกีฬาสี"),

    # =========================================================================
    # 2. ขบวนพาเหรด เชียร์ และแฟนซี (Parade, Cheer & Costumes — 18 categories)
    # =========================================================================
    ("ขบวนพาเหรดเดินสวนสนาม", "ขบวนพาเหรดและเดินสวนสนาม", "พาเหรดและเชียร์", "school parade marching procession walking in formation holding banners ขบวนพาเหรดเดินสวนสนาม"),
    ("ดรัมเมเยอร์ควงคทา", "ดรัมเมเยอร์และคทา", "พาเหรดและเชียร์", "drum major twirling baton sparkly parade costume tall hat boots ดรัมเมเยอร์ควงคทา"),
    ("ถือป้ายคณะสี / ป้ายขบวน", "ผู้ถือป้ายคณะสีและป้ายขบวน", "พาเหรดและเชียร์", "students holding decorated school color sign board plaque leading parade ถือป้ายคณะสี"),
    ("ถือธงคณะสี / โบกธงใหญ่", "ขบวนธงและผู้โบกธง", "พาเหรดและเชียร์", "students carrying waving large colorful flags banners marching ถือธงโบกธงคณะสี"),
    ("ขบวนแฟนซีและรณรงค์", "ขบวนแฟนซีและรณรงค์", "พาเหรดและเชียร์", "creative theme parade float props slogan signs environmental campaign ขบวนแฟนซีรณรงค์"),
    ("เชียร์ลีดเดอร์การแสดง", "เชียร์ลีดเดอร์", "พาเหรดและเชียร์", "cheerleaders performing choreography stunts pom poms bright costume on field เชียร์ลีดเดอร์แสดง"),
    ("สแตนด์เชียร์ / อัฒจันทร์กองเชียร์", "สแตนด์เชียร์และอัฒจันทร์", "พาเหรดและเชียร์", "hundreds of students seated in colorful rows on cheering grandstand bleachers สแตนด์เชียร์อัฒจันทร์"),
    ("แปรอักษร / ป้ายเพลทสแตนด์เชียร์", "แปรอักษรและเพลทสแตนด์เชียร์", "พาเหรดและเชียร์", "card stunt flip board mosaic letters crowd cheering stand แปรอักษรสแตนด์เชียร์"),
    ("ผู้นำเชียร์ / หลีดหน้าสแตนด์", "ผู้นำเชียร์หน้าสแตนด์", "พาเหรดและเชียร์", "cheer captain leader standing in front conducting crowd waving hands ผู้นำเชียร์หน้าสแตนด์"),
    ("ตีกลองเชียร์ / กองเชียร์ข้างสนาม", "กองเชียร์และตีกลองเชียร์", "พาเหรดและเชียร์", "students beating big bass drum cheering waving pom poms on sideline ตีกลองเชียร์กองเชียร์"),
    ("มาสคอตประจำคณะสี", "มาสคอตและตัวการ์ตูน", "พาเหรดและเชียร์", "funny giant plush mascot costume character posing with students มาสคอตคณะสี"),
    ("ชุดไทยประยุกต์ / ชุดสไบ", "ชุดไทยและชุดผ้าไทย", "พาเหรดและเชียร์", "Thai traditional dress sabai silk brocade chong kraben gold jewelry ชุดไทยสไบผ้าไทย"),
    ("ชุดประจำชาติ / นานาชาติ", "ชุดประจำชาติและนานาชาติ", "พาเหรดและเชียร์", "international cultural traditional attire kimono hanbok ao dai cheongsam ชุดประจำชาตินานาชาติ"),
    ("ชุดแฟนซี / คอสเพลย์", "ชุดแฟนซีและคอสเพลย์", "พาเหรดและเชียร์", "elaborate fantasy cosplay wig wings colorful theatrical costume makeup ชุดแฟนซีคอสเพลย์"),
    ("ชุดรักษ์โลก / ชุดรีไซเคิล", "ชุดรีไซเคิลและรักษ์โลก", "พาเหรดและเชียร์", "creative fashion dress made from recycled plastic newspaper cardboard ชุดรีไซเคิลรักษ์โลก"),
    ("แต่งหน้าทำผมเตรียมขบวน", "เบื้องหลังแต่งหน้าและเตรียมชุด", "พาเหรดและเชียร์", "backstage students doing makeup hair dressing up before parade show แต่งหน้าทำผมเบื้องหลัง"),
    ("ประกวดเดินแบบ / ดาวเดือน", "ประกวดเดินแบบและดาวเดือน", "พาเหรดและเชียร์", "student fashion runway pageant walking posing on stage spotlight ประกวดเดินแบบดาวเดือน"),
    ("ขบวนกลองยาว / แตรวงพื้นบ้าน", "ขบวนกลองยาวและรำหน้าขบวน", "พาเหรดและเชียร์", "Thai long drum parade klong yao festive traditional dancing procession ขบวนกลองยาว"),

    # =========================================================================
    # 3. การแสดง ดนตรี และเวที (Stage, Music & Dance — 16 categories)
    # =========================================================================
    ("คอนเสิร์ตวงดนตรีสากล", "วงดนตรีสากลและคอนเสิร์ต", "การแสดงและดนตรี", "school rock pop music band performing live together on stage lights วงดนตรีสากลคอนเสิร์ต"),
    ("มือกีตาร์ไฟฟ้า / กีตาร์โปร่ง", "กีตาร์และเบสบนเวที", "การแสดงและดนตรี", "student musician playing electric guitar acoustic guitar or bass guitar เล่นกีตาร์เล่นเบส"),
    ("มือกลองชุด", "ตีกลองชุด", "การแสดงและดนตรี", "student drummer playing acoustic drum kit cymbals drumsticks on stage ตีกลองชุด"),
    ("คีย์บอร์ด / เปียโน", "เปียโนและคีย์บอร์ด", "การแสดงและดนตรี", "student playing piano electronic keyboard synthesizer music เล่นเปียโนคีย์บอร์ด"),
    ("วงโยธวาทิต / ดุริยางค์", "วงโยธวาทิตและดุริยางค์", "การแสดงและดนตรี", "marching band brass trumpet trombone saxophone snare drum uniform วงโยธวาทิตดุริยางค์"),
    ("ดนตรีไทย / ระนาด / ขิม", "ดนตรีไทยและวงปี่พาทย์", "การแสดงและดนตรี", "Thai classical musical instruments ranat xylophone khim saw traditional music ดนตรีไทยระนาดขิม"),
    ("ร้องเพลงเดี่ยวบนเวที", "ร้องเพลงบนเวที", "การแสดงและดนตรี", "solo singer holding microphone singing emotionally under stage spotlight ร้องเพลงเดี่ยวบนเวที"),
    ("ร้องเพลงประสานเสียง", "ร้องเพลงประสานเสียง", "การแสดงและดนตรี", "school choir chorus group singing together in rows on stage ร้องเพลงประสานเสียง"),
    ("เต้นโคฟเวอร์แดนซ์ (Cover Dance)", "เต้นโคฟเวอร์แดนซ์", "การแสดงและดนตรี", "teen dance crew K-pop T-pop cover dance choreography on stage เต้นโคฟเวอร์แดนซ์"),
    ("เต้นสตรีทแดนซ์ / บีบอย", "สตรีทแดนซ์และเต้นร่วมสมัย", "การแสดงและดนตรี", "hip hop street dance b-boy contemporary dynamic dance movement เต้นสตรีทแดนซ์"),
    ("นาฏศิลป์ไทย / รำไทย", "นาฏศิลป์ไทยและรำไทย", "การแสดงและดนตรี", "Thai classical dance graceful hand gestures crown silk costume performance รำไทยนาฏศิลป์"),
    ("ละครเวที / การแสดงบทบาทสมมติ", "ละครเวทีและการแสดง", "การแสดงและดนตรี", "school drama theater acting play stage backdrop performers ละครเวทีการแสดง"),
    ("พิธีกร / ผู้ดำเนินรายการ", "พิธีกรและผู้ประกาศ", "การแสดงและดนตรี", "MC host presenter holding microphone cue card speaking on stage พิธีกรถือไมค์ดำเนินรายการ"),
    ("การแสดงความสามารถพิเศษ", "การแสดงความสามารถพิเศษ", "การแสดงและดนตรี", "student talent show magic juggling acrobatics solo stage showcase แสดงความสามารถพิเศษ"),
    ("ผู้ชมหน้าเวทีและแสงแฟลช", "ผู้ชมคอนเสิร์ตและบรรยากาศหน้าเวที", "การแสดงและดนตรี", "cheering audience crowd raising hands phone flashlights facing concert stage ผู้ชมหน้าเวที"),
    ("แสงสีและเอฟเฟกต์บนเวที", "แสงสีและเวทีการแสดง", "การแสดงและดนตรี", "dramatic concert stage spotlights laser beams smoke fog LED screen แสงสีเวทีการแสดง"),

    # =========================================================================
    # 4. พิธีการ ราชพิธี และศาสนา (Ceremonies & Religion — 16 categories)
    # =========================================================================
    ("พิธีเทิดพระเกียรติ / ถวายพระพร", "พิธีเทิดพระเกียรติและถวายพระพร", "พิธีการและศาสนา", "Thai royal tribute ceremony royal portrait gold floral pedestal bowing พิธีเทิดพระเกียรติถวายพระพร"),
    ("ถวายพานพุ่มราชสักการะ", "ถวายพานพุ่มและวางพวงมาลา", "พิธีการและศาสนา", "formal Thai ceremony offering gold silver floral tray phan phum wreath ถวายพานพุ่มวางพวงมาลา"),
    ("เข้าแถวหน้าเสาธงยามเช้า", "กิจกรรมหน้าเสาธง", "พิธีการและศาสนา", "students standing neatly in straight morning assembly rows school yard เข้าแถวหน้าเสาธง"),
    ("เชิญธงชาติ / เคารพธงชาติ", "เชิญธงชาติและเคารพธงชาติ", "พิธีการและศาสนา", "Thai national flagpole raising flag students saluting morning ceremony เชิญธงชาติเคารพธงชาติ"),
    ("ผู้บริหาร / คุณครูกล่าวเปิดงาน", "ผู้บริหารและคุณครูกล่าวสุนทรพจน์", "พิธีการและศาสนา", "school director principal or teacher speaking at formal podium lectern ผู้บริหารกล่าวเปิดงาน"),
    ("พิธีเปิด / ตัดริบบิ้น / ลั่นฆ้อง", "พิธีเปิดงานและตัดริบบิ้น", "พิธีการและศาสนา", "grand opening ceremony ribbon cutting gong striking confetti VIP guests พิธีเปิดตัดริบบิ้น"),
    ("มอบเกียรติบัตร / ใบประกาศ", "มอบเกียรติบัตรและประกาศนียบัตร", "พิธีการและศาสนา", "student receiving framed certificate diploma handshake on stage มอบเกียรติบัตร"),
    ("มอบถ้วยรางวัลและเหรียญรางวัล", "มอบถ้วยรางวัลและเหรียญรางวัล", "พิธีการและศาสนา", "award presentation trophy cup gold medal podium celebration winners มอบถ้วยรางวัลเหรียญรางวัล"),
    ("พิธีไหว้ครู / ถือพานไหว้ครู", "พิธีไหว้ครู", "พิธีการและศาสนา", "Thai Wai Kru ceremony students kneeling holding intricate floral tray phan พิธีไหว้ครูพานไหว้ครู"),
    ("พิธีมุทิตาจิต / เกษียณอายุครู", "พิธีมุทิตาจิตและอำลาครู", "พิธีการและศาสนา", "Thai teacher retirement appreciation ceremony floral garland respect พิธีมุทิตาจิตเกษียณครู"),
    ("ทำบุญตักบาตร / ถวายสังฆทาน", "ทำบุญตักบาตรและพิธีสงฆ์", "พิธีการและศาสนา", "Buddhist merit making offering food alms bowls monks in saffron robes ทำบุญตักบาตร"),
    ("พระสงฆ์เจริญพระพุทธมนต์", "พระสงฆ์และพิธีทางศาสนา", "พิธีการและศาสนา", "Buddhist monks seated chanting prayer ceremony shrine lotus candles พระสงฆ์สวดมนต์"),
    ("พิธีวันแม่แห่งชาติ", "พิธีวันแม่แห่งชาติ", "พิธีการและศาสนา", "Thai Mothers Day jasmine garland mother and child hugging bowing ceremony วันแม่แห่งชาติ"),
    ("พิธีวันพ่อแห่งชาติ", "พิธีวันพ่อแห่งชาติ", "พิธีการและศาสนา", "Thai Fathers Day yellow shirt yellow marigold flower formal tribute ceremony วันพ่อแห่งชาติ"),
    ("เลือกตั้งสภานักเรียน / หาเสียง", "เลือกตั้งสภานักเรียนและหาเสียง", "พิธีการและศาสนา", "school student council election ballot box voting booth campaign poster เลือกตั้งสภานักเรียน"),
    ("กล่าวคำปฏิญาณ / ถวายสัตย์", "กล่าวคำปฏิญาณและพิธีการ", "พิธีการและศาสนา", "formal student oath swearing ceremony standing respectfully in hall กล่าวคำปฏิญาณ"),

    # =========================================================================
    # 5. ปัจฉิมนิเทศและเทศกาล (Graduation & Festivals — 14 categories)
    # =========================================================================
    ("ปัจฉิมนิเทศ / สายสะพายและมงกุฎ", "ปัจฉิมนิเทศและอำลาสถาบัน", "ปัจฉิมนิเทศและเทศกาล", "Thai high school graduation farewell sash crown polaroid garland senior students ปัจฉิมนิเทศสายสะพาย"),
    ("บูมรุ่นพี่ / ล้อมวงอำลา", "บูมรุ่นพี่และล้อมวงอำลา", "ปัจฉิมนิเทศและเทศกาล", "students forming circle cheering booming farewell clapping around senior graduates บูมรุ่นพี่ล้อมวง"),
    ("เขียนเสื้อปัจฉิม / เซ็นเสื้อเพื่อน", "เขียนเสื้อปัจฉิม", "ปัจฉิมนิเทศและเทศกาล", "students signing writing messages with marker pen on white school shirt back เขียนเสื้อปัจฉิม"),
    ("มอบช่อดอกไม้และของขวัญยินดี", "ช่อดอกไม้และของขวัญแสดงความยินดี", "ปัจฉิมนิเทศและเทศกาล", "student holding flower bouquet sunflower plush doll money garland graduation gift ช่อดอกไม้ของขวัญ"),
    ("ลูกโป่งและซุ้มถ่ายรูปยินดี", "ลูกโป่งและซุ้มถ่ายรูปปัจฉิม", "ปัจฉิมนิเทศและเทศกาล", "graduation congratulations balloons arch backdrop photo booth students ลูกโป่งซุ้มถ่ายรูป"),
    ("คริสต์มาส / ต้นคริสต์มาสและซานต้า", "เทศกาลคริสต์มาส", "ปัจฉิมนิเทศและเทศกาล", "Christmas tree Santa hat red green tinsel holiday celebration school คริสต์มาสซานต้า"),
    ("ปีใหม่ / จับฉลากของขวัญ", "งานปีใหม่และจับฉลากของขวัญ", "ปัจฉิมนิเทศและเทศกาล", "New Year party gift exchange wrapped presents festive confetti celebration ปีใหม่จับฉลาก"),
    ("วันลอยกระทง", "เทศกาลวันลอยกระทง", "ปัจฉิมนิเทศและเทศกาล", "Loy Krathong Thai festival banana leaf krathong candle lantern pond ลอยกระทง"),
    ("วันสงกรานต์ / รดน้ำดำหัว", "เทศกาลสงกรานต์และรดน้ำดำหัว", "ปัจฉิมนิเทศและเทศกาล", "Songkran Thai New Year water pouring blessing elders floral shirt สงกรานต์รดน้ำดำหัว"),
    ("วันวาเลนไทน์ / ติดสติกเกอร์หัวใจ", "วันวาเลนไทน์", "ปัจฉิมนิเทศและเทศกาล", "Valentine day red rose heart stickers pasted on school shirt pink theme วาเลนไทน์สติกเกอร์หัวใจ"),
    ("วันฮาโลวีน", "เทศกาลฮาโลวีน", "ปัจฉิมนิเทศและเทศกาล", "Halloween spooky costume pumpkin witch ghost face paint decoration ฮาโลวีน"),
    ("วันสุนทรภู่ / ชุดตัวละครวรรณคดี", "วันสุนทรภู่และวรรณคดีไทย", "ปัจฉิมนิเทศและเทศกาล", "Sunthorn Phu Thai literature character costume Phra Aphai Mani mermaid วันสุนทรภู่"),
    ("วันตรุษจีน / ชุดกี่เพ้า", "เทศกาลตรุษจีน", "ปัจฉิมนิเทศและเทศกาล", "Chinese New Year red lanterns cheongsam lion dance gold decorations ตรุษจีน"),
    ("งานวันภาษาไทย / วัฒนธรรมไทย", "วันภาษาไทยและวัฒนธรรม", "ปัจฉิมนิเทศและเทศกาล", "Thai language and cultural heritage school event calligraphy traditional dress วันภาษาไทย"),

    # =========================================================================
    # 6. ภาพบุคคลและอารมณ์ภาพ (Portraits & Candid Emotions — 16 categories)
    # =========================================================================
    ("พอร์ตเทรตเดี่ยวหน้าตรง", "ภาพพอร์ตเทรตบุคคลเดี่ยว", "บุคคลและอารมณ์ภาพ", "sharp close-up solo portrait of one student looking directly at camera bokeh พอร์ตเทรตเดี่ยว"),
    ("พอร์ตเทรตเต็มตัว / ท่าโพสแฟชั่น", "ภาพบุคคลเต็มตัว", "บุคคลและอารมณ์ภาพ", "full body standing portrait of one student posing stylishly outdoors ภาพบุคคลเต็มตัว"),
    ("ภาพทีเผลอ (Candid เดี่ยว)", "ภาพทีเผลอ (Candid)", "บุคคลและอารมณ์ภาพ", "natural unposed candid documentary shot of one student unaware of camera ภาพแคนดิดทีเผลอ"),
    ("ภาพแคนดิดกำลังพูดคุยกัน", "ภาพแคนดิดสนทนาและบรรยากาศ", "บุคคลและอารมณ์ภาพ", "candid moment of students talking chatting naturally together not posing แคนดิดกำลังคุยกัน"),
    ("ภาพหันข้าง / มุมด้านข้าง", "ภาพบุคคลมุมด้านข้าง", "บุคคลและอารมณ์ภาพ", "side profile portrait of student looking away natural light depth of field ภาพบุคคลมุมด้านข้าง"),
    ("รอยยิ้มและเสียงหัวเราะ", "รอยยิ้มและเสียงหัวเราะ", "บุคคลและอารมณ์ภาพ", "joyful bright laughing big genuine smile happy expression close-up รอยยิ้มและเสียงหัวเราะ"),
    ("จังหวะดีใจ / ชูมือฉลองชัยชนะ", "จังหวะดีใจและฉลองชัยชนะ", "บุคคลและอารมณ์ภาพ", "excited students raising arms cheering celebrating victory jumping joy ดีใจชูมือฉลอง"),
    ("โมเมนต์ซาบซึ้ง / กอดแสดงความยินดี", "โมเมนต์ซาบซึ้งและกอดกัน", "บุคคลและอารมณ์ภาพ", "emotional warm hug embracing tearing up touching friendship moment ซาบซึ้งกอดกัน"),
    ("ท่าชูสองนิ้ว (V-Sign)", "ท่าชูสองนิ้ว (V-Sign)", "บุคคลและอารมณ์ภาพ", "smiling student posing making V-sign peace sign gesture with fingers ชูสองนิ้ว"),
    ("ท่ามินิฮาร์ท / ทำมือรูปหัวใจ", "ท่ามินิฮาร์ทและหัวใจ", "บุคคลและอารมณ์ภาพ", "student making finger heart mini heart or two-hand heart sign smiling มินิฮาร์ททำมือรูปหัวใจ"),
    ("เซลฟี่ / ถือมือถือถ่ายรูป", "เซลฟี่และถ่ายรูปมือถือ", "บุคคลและอารมณ์ภาพ", "students taking selfie holding smartphone camera posing close together เซลฟี่มือถือ"),
    ("ตั้งใจทำงาน / มีสมาธิ", "ภาพตั้งใจและมีสมาธิ", "บุคคลและอารมณ์ภาพ", "focused concentrated expression of student working intensely on task ตั้งใจมีสมาธิ"),
    ("ภาพนักเรียนกับคุณครู", "ภาพนักเรียนกับคุณครู", "บุคคลและอารมณ์ภาพ", "warm photo of high school students smiling posing with their teacher นักเรียนกับคุณครู"),
    ("ภาพผู้ปกครองและครอบครัว", "ภาพผู้ปกครองและครอบครัว", "บุคคลและอารมณ์ภาพ", "parents family members visiting school smiling taking photo with student ผู้ปกครองและครอบครัว"),
    ("ภาพคุณครูและบุคลากรโรงเรียน", "ภาพคุณครูและบุคลากร", "บุคคลและอารมณ์ภาพ", "school teachers faculty staff posing together in formal uniform คุณครูและบุคลากร"),
    ("รุ่นน้องและรุ่นพี่ร่วมกิจกรรม", "รุ่นพี่รุ่นน้องร่วมกิจกรรม", "บุคคลและอารมณ์ภาพ", "older and younger students interacting mentoring bonding together รุ่นพี่รุ่นน้อง"),

    # =========================================================================
    # 7. กลุ่มเพื่อนและภาพหมู่ (Friends & Group Photos — 8 categories)
    # =========================================================================
    ("ถ่ายรูปคู่เพื่อนสนิท 2 คน", "ถ่ายรูปคู่เพื่อนสนิท", "กลุ่มเพื่อนและห้องเรียน", "two best friends standing side by side smiling posing closely together ถ่ายรูปคู่สองคน"),
    ("ถ่ายรูปกลุ่มเพื่อน 3-6 คน", "ถ่ายรูปกลุ่มเพื่อน", "กลุ่มเพื่อนและห้องเรียน", "small group of 3 to 6 high school friends smiling posing casually together กลุ่มเพื่อน 3-6 คน"),
    ("กอดคอ / โอบไหล่กลุ่มเพื่อน", "กลุ่มเพื่อนกอดคอโอบไหล่", "กลุ่มเพื่อนและห้องเรียน", "close friends arms around shoulders hugging playfully laughing together กอดคอโอบไหล่เพื่อน"),
    ("ถ่ายรูปหมู่ทั้งห้องเรียน", "ถ่ายรูปหมู่ห้องเรียน", "กลุ่มเพื่อนและห้องเรียน", "medium class group photo of 15 to 40 students lined up in rows smiling ถ่ายรูปหมู่ทั้งห้อง"),
    ("ถ่ายรูปหมู่ทั้งทีมกีฬา / ชมรม", "ถ่ายรูปหมู่ทีมและชมรม", "กลุ่มเพื่อนและห้องเรียน", "sports team or club members posing in matching uniforms crouching front row ถ่ายรูปหมู่ทีม"),
    ("ถ่ายรูปหมู่ขนาดใหญ่ทั้งคณะสี / ระดับชั้น", "ภาพหมู่ขนาดใหญ่ทั้งคณะสีและระดับชั้น", "กลุ่มเพื่อนและห้องเรียน", "massive crowd group photo of hundreds of students together wide shot ภาพหมู่ขนาดใหญ่"),
    ("ท่านั่งพื้น / ท่าโพสกลุ่มสุดสร้างสรรค์", "ท่าโพสกลุ่มสร้างสรรค์", "กลุ่มเพื่อนและห้องเรียน", "friends posing creatively jumping pyramid peace circle fun group pose ท่าโพสกลุ่มสนุกสนาน"),
    ("เดินไปด้วยกันเป็นกลุ่ม", "เดินเล่นและเดินเป็นกลุ่ม", "กลุ่มเพื่อนและห้องเรียน", "group of students walking together across school courtyard talking เดินด้วยกันเป็นกลุ่ม"),

    # =========================================================================
    # 8. วิชาการ วิทยาศาสตร์ และเทคโนโลยี (Academics & STEM — 12 categories)
    # =========================================================================
    ("การทดลองวิทยาศาสตร์ / ห้องแล็บ", "วิทยาศาสตร์และการทดลอง", "วิชาการและวิทยาศาสตร์", "science laboratory chemistry physics experiment beaker microscope test tube วิทยาศาสตร์การทดลอง"),
    ("หุ่นยนต์และอิเล็กทรอนิกส์ (Robotics)", "หุ่นยนต์และเทคโนโลยี (STEM)", "วิชาการและวิทยาศาสตร์", "robotics competition Arduino circuit robot car STEM engineering students หุ่นยนต์เทคโนโลยี"),
    ("คอมพิวเตอร์และเขียนโปรแกรม", "คอมพิวเตอร์และไอที", "วิชาการและวิทยาศาสตร์", "students using desktop computers laptops coding digital media computer lab คอมพิวเตอร์เขียนโปรแกรม"),
    ("โครงงานและบอร์ดนิทรรศการ", "นิทรรศการและบอร์ดโครงงาน", "วิชาการและวิทยาศาสตร์", "science fair academic exhibition poster display boards presenting project นิทรรศการบอร์ดโครงงาน"),
    ("ตอบปัญหาวิชาการ / แข่งขันบนเวที", "แข่งขันตอบปัญหาวิชาการ", "วิชาการและวิทยาศาสตร์", "academic quiz bowl competition buzzer teams answering questions on stage แข่งขันตอบปัญหาวิชาการ"),
    ("การเรียนการสอนในห้องเรียน", "บรรยากาศในห้องเรียน", "วิชาการและวิทยาศาสตร์", "students sitting at wooden classroom desks studying whiteboard teacher ห้องเรียนการเรียนการสอน"),
    ("สอบ / เขียนหนังสือ / ทำกิจกรรมกลุ่ม", "ทำแบบทดสอบและงานกลุ่ม", "วิชาการและวิทยาศาสตร์", "students writing exam paper taking notes working together at table ทำข้อสอบทำงานกลุ่ม"),
    ("การอบรม / สัมมนา / ฟังบรรยาย", "อบรมสัมมนาและบรรยาย", "วิชาการและวิทยาศาสตร์", "workshop seminar lecture speaker projector presentation seated audience อบรมสัมมนาบรรยาย"),
    ("ห้องสมุดและการอ่านหนังสือ", "ห้องสมุดและการอ่านหนังสือ", "วิชาการและวิทยาศาสตร์", "school library bookshelves students reading books studying quietly ห้องสมุดอ่านหนังสือ"),
    ("แนะแนวการศึกษาต่อ / เปิดบ้านวิชาการ", "แนะแนวและเปิดบ้านวิชาการ (Open House)", "วิชาการและวิทยาศาสตร์", "school open house university guidance counseling booth brochures Open House แนะแนว"),
    ("การโต้วาที / สุนทรพจน์", "โต้วาทีและประกวดสุนทรพจน์", "วิชาการและวิทยาศาสตร์", "debate speech contest student speaking eloquently at microphone podium โต้วาทีสุนทรพจน์"),
    ("ดาราศาสตร์ / กล้องโทรทรรศน์", "ดาราศาสตร์และท้องฟ้าจำลอง", "วิชาการและวิทยาศาสตร์", "astronomy telescope stargazing planetarium space exhibition ดาราศาสตร์กล้องโทรทรรศน์"),

    # =========================================================================
    # 9. ศิลปะ ชมรม และงานฝีมือ (Arts, Crafts & Clubs — 8 categories)
    # =========================================================================
    ("วาดภาพและระบายสี", "ศิลปะและวาดภาพระบายสี", "ศิลปะและชุมนุม", "students painting drawing canvas watercolor brushes art contest ศิลปะวาดภาพระบายสี"),
    ("งานประดิษฐ์ / หัตถกรรม / DIY", "งานประดิษฐ์และหัตถกรรม", "ศิลปะและชุมนุม", "handmade craft paper cutting origami floral garland making workshop งานประดิษฐ์ DIY"),
    ("จัดแสดงผลงานศิลปะ", "แกลเลอรี่และผลงานศิลปะ", "ศิลปะและชุมนุม", "art exhibition displayed paintings sculptures student artwork showcase ผลงานศิลปะ"),
    ("การแกะสลักและร้อยมาลัย", "แกะสลักและงานใบตอง", "ศิลปะและชุมนุม", "Thai fruit carving banana leaf krathong folding flower garland craft แกะสลักงานใบตอง"),
    ("ชมรมภาษาและวัฒนธรรมต่างประเทศ", "ชมรมภาษาต่างประเทศ", "ศิลปะและชุมนุม", "Japanese Korean Chinese English club calligraphy cultural booth ชมรมภาษาต่างประเทศ"),
    ("ถ่ายภาพและผลิตสื่อหนังสั้น", "ชมรมถ่ายภาพและผลิตสื่อ", "ศิลปะและชุมนุม", "student film crew video camera gimbal clapperboard media production ผลิตสื่อหนังสั้น"),
    ("จัดบอร์ดและตกแต่งซุ้ม", "ตกแต่งบอร์ดและสถานที่", "ศิลปะและชุมนุม", "students crafting decorating colorful banners balloons backdrop props ตกแต่งบอร์ดและซุ้ม"),
    ("เกษตรและสวนพฤกษศาสตร์โรงเรียน", "เกษตรและพฤกษศาสตร์", "ศิลปะและชุมนุม", "school gardening planting vegetables greenhouse botanical garden เกษตรโรงเรียน"),

    # =========================================================================
    # 10. ลูกเสือ ค่าย และจิตอาสา (Scout, Camps & Volunteer — 8 categories)
    # =========================================================================
    ("ลูกเสือ เนตรนารี และยุวกาชาด", "ลูกเสือ เนตรนารี และยุวกาชาด", "ลูกเสือ ค่าย และจิตอาสา", "Thai boy scouts girl guides red cross youth khaki green uniform neckerchief ลูกเสือเนตรนารี"),
    ("นักศึกษาวิชาทหาร (รด.)", "นักศึกษาวิชาทหาร (รด.)", "ลูกเสือ ค่าย และจิตอาสา", "Thai reserve officer training corps ROR DOR green military student uniform นักศึกษาวิชาทหาร รด."),
    ("กิจกรรมฐานผจญภัย / ค่ายพักแรม", "เข้าค่ายและฐานผจญภัย", "ลูกเสือ ค่าย และจิตอาสา", "outdoor scout camp tents rope obstacle adventure team building game ค่ายลูกเสือฐานผจญภัย"),
    ("กิจกรรมรอบกองไฟ", "กิจกรรมรอบกองไฟ", "ลูกเสือ ค่าย และจิตอาสา", "nighttime campfire bonfire performance students sitting in circle outdoors รอบกองไฟ"),
    ("ค่ายคุณธรรม / นั่งสมาธิ", "ค่ายคุณธรรมและปฏิบัติธรรม", "ลูกเสือ ค่าย และจิตอาสา", "students dressed in white meditating praying mindfulness dharma camp ค่ายคุณธรรมนั่งสมาธิ"),
    ("กิจกรรมละลายพฤติกรรม / สันทนาการ", "สันทนาการและละลายพฤติกรรม", "ลูกเสือ ค่าย และจิตอาสา", "fun icebreaker recreation game students clapping dancing in circle สันทนาการละลายพฤติกรรม"),
    ("จิตอาสา / บำเพ็ญประโยชน์", "กิจกรรมจิตอาสาและบำเพ็ญประโยชน์", "ลูกเสือ ค่าย และจิตอาสา", "student volunteers cleaning picking litter planting trees community service จิตอาสาบำเพ็ญประโยชน์"),
    ("ทัศนศึกษา / ดูงานนอกสถานที่", "ทัศนศึกษาและดูงานนอกสถานที่", "ลูกเสือ ค่าย และจิตอาสา", "student field trip excursion museum zoo outdoor tour bus learning ทัศนศึกษาดูงาน"),

    # =========================================================================
    # 11. สภานักเรียน ทีมงาน และโสตฯ (Student Council & Staff — 8 categories)
    # =========================================================================
    ("สภานักเรียนปฏิบัติหน้าที่", "สภานักเรียนและคณะกรรมการ", "สภานักเรียนและทีมงาน", "student council committee members wearing lanyard blazer badge organizing event สภานักเรียนปฏิบัติหน้าที่"),
    ("ทีมงานสตาฟฟ์และวิทยุสื่อสาร", "ทีมงานจัดงานและสตาฟฟ์", "สภานักเรียนและทีมงาน", "event staff crew wearing vest walkie talkie radio clipboard coordinating สตาฟฟ์วิทยุสื่อสาร"),
    ("ช่างภาพถือกล้อง DSLR / เลนส์", "ช่างภาพและทีมถ่ายภาพ", "สภานักเรียนและทีมงาน", "photographer holding DSLR mirrorless camera telephoto lens shooting event ช่างภาพถือกล้อง"),
    ("ทีมโสตฯ / ควบคุมเครื่องเสียงและไฟ", "ทีมโสตทัศนูปกรณ์และคุมเสียง", "สภานักเรียนและทีมงาน", "audio visual AV technician operating sound mixer console lighting control laptop ทีมโสตฯคุมเสียงไฟ"),
    ("จุดลงทะเบียนและต้อนรับ", "จุดลงทะเบียนและฝ่ายต้อนรับ", "สภานักเรียนและทีมงาน", "registration welcome desk sign-in table name badges greeting guests จุดลงทะเบียนต้อนรับ"),
    ("การประชุมวางแผนทีมงาน", "ประชุมวางแผนและเตรียมงาน", "สภานักเรียนและทีมงาน", "committee team meeting sitting around table brainstorming laptops notes ประชุมวางแผนทีมงาน"),
    ("ขนย้ายอุปกรณ์และตั้งเวที", "เบื้องหลังตั้งเวทีและเตรียมสถานที่", "สภานักเรียนและทีมงาน", "crew setting up tents chairs speakers stage equipment behind the scenes เตรียมสถานที่ตั้งเวที"),
    ("รับบริจาคและช่วยเหลือสังคม", "โครงการรับบริจาคและการกุศล", "สภานักเรียนและทีมงาน", "students holding donation box charity fundraising campaign booth รับบริจาคการกุศล"),

    # =========================================================================
    # 12. บูธกิจกรรม ตลาดนัด และอาหาร (Booths, Market & Food — 8 categories)
    # =========================================================================
    ("ซุ้มเกมและกิจกรรมสนุก", "ซุ้มเกมและกิจกรรมสนุก", "บูธ อาหาร และตลาดนัด", "school fair carnival game stall ring toss dart booth colorful tent ซุ้มเกมกิจกรรม"),
    ("บูธกิจกรรมและนิทรรศการ", "บูธกิจกรรมและซุ้มชมรม", "บูธ อาหาร และตลาดนัด", "student club activity booth tent banner interactive showcase ซุ้มชมรมบูธกิจกรรม"),
    ("ตลาดนัดนักเรียน / ขายของ", "ตลาดนัดนักเรียนและร้านค้า", "บูธ อาหาร และตลาดนัด", "student flea market selling handmade goods clothes snacks stalls ตลาดนัดนักเรียน"),
    ("ซุ้มอาหารและเครื่องดื่ม", "อาหารและเครื่องดื่มในงาน", "บูธ อาหาร และตลาดนัด", "school food stall drinks iced tea snacks serving students ซุ้มอาหารและเครื่องดื่ม"),
    ("ทำอาหารและปิ้งย่าง", "ทำอาหารและประกอบอาหาร", "บูธ อาหาร และตลาดนัด", "students cooking frying grilling food pan apron culinary activity ทำอาหารปิ้งย่าง"),
    ("ขนมหวาน เบเกอรี่ และไอศกรีม", "ขนมหวานและเบเกอรี่", "บูธ อาหาร และตลาดนัด", "desserts cupcakes ice cream sweet drinks colorful treats ขนมหวานไอศกรีม"),
    ("นั่งรับประทานอาหารร่วมกัน", "พักรับประทานอาหาร", "บูธ อาหาร และตลาดนัด", "students sitting at canteen table eating lunch snacks together พักกินข้าวร่วมกัน"),
    ("แจกน้ำดื่มและสวัสดิการ", "จุดบริการน้ำดื่มและสวัสดิการ", "บูธ อาหาร และตลาดนัด", "water cooler distribution ice bucket refreshing drinks welfare booth จุดบริการน้ำดื่ม"),

    # =========================================================================
    # 13. สถานที่และบรรยากาศโรงเรียน (Venues & Campus — 10 categories)
    # =========================================================================
    ("หอประชุมใหญ่", "หอประชุมและกิจกรรมในอาคาร", "สถานที่และบรรยากาศ", "large indoor school auditorium hall seated audience ceiling lights stage หอประชุมใหญ่"),
    ("โดมกีฬา / ลานอเนกประสงค์มีหลังคา", "โดมกีฬาและลานอเนกประสงค์", "สถานที่และบรรยากาศ", "covered school sports dome multi-purpose pavilion roof outdoor court โดมกีฬาลานอเนกประสงค์"),
    ("สนามหญ้าและสนามฟุตบอล", "สนามหญ้าและพื้นที่กลางแจ้ง", "สถานที่และบรรยากาศ", "open green grass school football field track sunny blue sky สนามหญ้ากลางแจ้ง"),
    ("อาคารเรียนและระเบียง", "อาคารเรียนและบรรยากาศโรงเรียน", "สถานที่และบรรยากาศ", "Thai school campus multi-story building corridor balcony stairs อาคารเรียนและระเบียง"),
    ("สวนหย่อมและร่มไม้ในโรงเรียน", "สวนหย่อมและธรรมชาติในโรงเรียน", "สถานที่และบรรยากาศ", "green trees shaded park benches garden courtyard campus nature สวนหย่อมต้นไม้โรงเรียน"),
    ("ป้ายงาน / ฉากหลังเวที / แบนเนอร์", "ป้ายงานและฉากหลังกิจกรรม", "สถานที่และบรรยากาศ", "large event vinyl banner backdrop stage sign school crest logo decoration ป้ายงานแบนเนอร์"),
    ("บรรยากาศยามเช้า / แดดอ่อน", "บรรยากาศยามเช้า", "สถานที่และบรรยากาศ", "bright fresh morning sunlight clear sky early school event atmosphere บรรยากาศยามเช้า"),
    ("แสงเย็นโกลเดนอาวร์ (Golden Hour)", "แสงเย็นและโกลเดนอาวร์", "สถานที่และบรรยากาศ", "warm orange golden hour sunset sunlight flare evening outdoor glow แสงเย็นโกลเดนอาวร์"),
    ("บรรยากาศงานกลางคืน / ไฟประดับ", "งานกลางคืนและแสงไฟประดับ", "สถานที่และบรรยากาศ", "nighttime school festival glowing fairy lights neon stage dark sky งานกลางคืนไฟประดับ"),
    ("ภาพมุมกว้าง / บรรยากาศฝูงชนทั้งงาน", "ภาพมุมกว้างและบรรยากาศฝูงชน", "สถานที่และบรรยากาศ", "wide-angle panoramic overview of huge crowd event atmosphere venue ภาพมุมกว้างฝูงชน"),

    # =========================================================================
    # 14. มุมกล้องและเทคนิคภาพ (Photography Style & Framing — 8 categories)
    # =========================================================================
    ("ภาพมุมสูง / มุมมองจากด้านบน", "ภาพมุมสูง (Top / High Angle)", "มุมกล้องและเทคนิคภาพ", "high angle aerial bird-eye view looking down from upper floor balcony ภาพมุมสูง"),
    ("ภาพโคลสอัพ / เจาะรายละเอียด", "ภาพโคลสอัพและรายละเอียดวัตถุ", "มุมกล้องและเทคนิคภาพ", "macro close-up detail shot focusing on object hands medal flowers texture ภาพโคลสอัพเจาะรายละเอียด"),
    ("ภาพเงาย้อนแสง (Silhouette)", "ภาพย้อนแสงและซิลูเอต", "มุมกล้องและเทคนิคภาพ", "dramatic backlit silhouette dark outline against bright sky or stage light ภาพย้อนแสงซิลูเอต"),
    ("ภาพแอ็กชันเคลื่อนไหว (Motion Action)", "ภาพแอ็กชันหยุดความเคลื่อนไหว", "มุมกล้องและเทคนิคภาพ", "dynamic fast action freeze-frame mid-air jump running motion energy ภาพแอ็กชันเคลื่อนไหว"),
    ("ภาพขาวดำ / โทนฟิล์มวินเทจ", "ภาพขาวดำและโทนฟิล์ม", "มุมกล้องและเทคนิคภาพ", "black and white monochrome or nostalgic vintage film grain aesthetic photo ภาพขาวดำโทนฟิล์ม"),
    ("ภาพโบเก้ / หน้าชัดหลังเบลอ", "ภาพหน้าชัดหลังเบลอ (Bokeh)", "มุมกล้องและเทคนิคภาพ", "shallow depth of field creamy circular bokeh lights blurred background ภาพโบเก้หน้าชัดหลังเบลอ"),
    ("ภาพมุมต่ำ / มุมเงยสุดเท่", "ภาพมุมต่ำและมุมเงย", "มุมกล้องและเทคนิคภาพ", "dramatic low angle shot looking upward against sky heroic framing ภาพมุมต่ำมุมเงย"),
    ("ภาพสะท้อน / มุมกรอบศิลปะ", "ภาพองค์ประกอบศิลปะ", "มุมกล้องและเทคนิคภาพ", "artistic framing reflection through window mirror doorway creative composition ภาพองค์ประกอบศิลปะ"),

    # =========================================================================
    # 15. เครื่องแต่งกายและชุดกิจกรรม (Uniforms & Attire — 9 categories)
    # =========================================================================
    ("ชุดนักเรียนไทย (เสื้อขาว)", "ชุดนักเรียนไทย", "เครื่องแต่งกายและชุดกิจกรรม", "Thai high school students in crisp white uniform shirt shorts skirt ชุดนักเรียนไทย"),
    ("ชุดพละโรงเรียน", "ชุดพละโรงเรียน", "เครื่องแต่งกายและชุดกิจกรรม", "students wearing school physical education PE tracksuit polo shirt shorts ชุดพละโรงเรียน"),
    ("เสื้อคณะสี / เสื้อกีฬาสี", "เสื้อคณะสีและชุดกีฬา", "เครื่องแต่งกายและชุดกิจกรรม", "students wearing bright matching color team sports jersey shirt เสื้อคณะสีกีฬาสี"),
    ("ชุดพื้นเมือง / ชุดผ้าไทยวันศุกร์", "ชุดพื้นเมืองและผ้าไทย", "เครื่องแต่งกายและชุดกิจกรรม", "students wearing Thai woven cotton silk local cultural school uniform ชุดผ้าไทยพื้นเมือง"),
    ("ชุดสุภาพ / ชุดสูทและเบลเซอร์", "ชุดสูทและชุดทางการ", "เครื่องแต่งกายและชุดกิจกรรม", "formal blazer suit necktie neat ceremony outfit student council ชุดสูทชุดทางการ"),
    ("ชุดไปรเวท / ชุดลำลองกิจกรรม", "ชุดลำลองและไปรเวท", "เครื่องแต่งกายและชุดกิจกรรม", "students wearing casual street wear t-shirt jeans hoodie outside uniform ชุดลำลองไปรเวท"),
    ("แว่นกันแดด / หมวก / พร็อพแฟชั่น", "พร็อพแฟชั่นและเครื่องประดับ", "เครื่องแต่งกายและชุดกิจกรรม", "fun accessories sunglasses party hats flower crowns playful props พร็อพแฟชั่นแว่นหมวก"),
    ("ป้ายคล้องคอ / เข็มกลัดกิจกรรม", "ป้ายคล้องคอและสัญลักษณ์งาน", "เครื่องแต่งกายและชุดกิจกรรม", "event staff lanyard ID badge ribbon pin school emblem closeup ป้ายคล้องคอสัญลักษณ์"),
    ("ธงและของตกแต่งประจำสี", "ธงและอุปกรณ์ตกแต่งสี", "เครื่องแต่งกายและชุดกิจกรรม", "colorful pom poms ribbons flags streamers sports day decorations ธงและของตกแต่งคณะสี"),
]

# =============================================================================
# DYNAMIC OPEN-VOCABULARY CONCEPT BANK (120+ Niche / Unexpected Contexts)
# Whenever a photo does not strongly fit the 185 curated school categories,
# SigLIP automatically discovers & assigns the exact matching niche category
# and registers it in `ai_vision_categories` with `is_auto_discovered = TRUE`.
# =============================================================================
DYNAMIC_CONCEPT_BANK: List[Tuple[str, str, str]] = [
    ("ถ้วยรางวัลและเหรียญรางวัลโคลสอัพ", "ถ้วยรางวัลและเหรียญรางวัล (โคลสอัพ)", "close-up still life photo of shiny gold trophies medals awards on table ถ้วยรางวัลเหรียญรางวัล"),
    ("พานดอกไม้และพวงมาลัย", "พานดอกไม้และพวงมาลัย", "intricate Thai jasmine flower garland phan pedestal floral arrangement พานดอกไม้พวงมาลัย"),
    ("ช่อดอกไม้โคลสอัพ", "ช่อดอกไม้และดอกไม้ตกแต่ง", "close-up bouquet of fresh roses sunflowers dried flowers wrapping paper ช่อดอกไม้"),
    ("ป้ายเชียร์และโปสเตอร์วาดมือ", "ป้ายเชียร์และโปสเตอร์วาดมือ", "handmade painted cheering sign board cardboard slogan poster artwork ป้ายเชียร์โปสเตอร์"),
    ("สไลด์นำเสนอและจอโปรเจกเตอร์", "จอโปรเจกเตอร์และสไลด์นำเสนอ", "large projector screen LED presentation slide text graphics in hall จอโปรเจกเตอร์สไลด์"),
    ("เอกสาร ตาราง และบอร์ดประกาศ", "เอกสารและบอร์ดประกาศ", "printed document paper schedule bulletin board notice sheet closeup เอกสารตารางประกาศ"),
    ("เครื่องดนตรีโคลสอัพ", "เครื่องดนตรี (ภาพเจาะรายละเอียด)", "close-up photo of guitar strings brass trumpet drum kit piano keys เครื่องดนตรีโคลสอัพ"),
    ("ลูกบอลและอุปกรณ์กีฬา", "อุปกรณ์กีฬาและลูกบอล", "football basketball volleyball shuttlecock cones sports equipment on floor อุปกรณ์กีฬาลูกบอล"),
    ("รองเท้ากีฬาและลู่วิ่ง", "รองเท้ากีฬาและลู่วิ่ง", "close-up running shoes cleats sneakers standing on athletic track รองเท้ากีฬาบนลู่วิ่ง"),
    ("กล้องถ่ายภาพและอุปกรณ์โสตฯ", "กล้องและอุปกรณ์ถ่ายภาพ", "DSLR camera lens tripod microphone lighting gear closeup กล้องและอุปกรณ์ถ่ายภาพ"),
    ("ร่มหลากสีและกันแดด", "ร่มและบรรยากาศกลางแดด", "colorful umbrellas parasols shading people outdoors sunny or rainy day ร่มกันแดดกันฝน"),
    ("บรรยากาศฝนตกและหลังฝน", "บรรยากาศฝนตกและท้องฟ้าครึ้ม", "rainy day wet pavement umbrellas puddles overcast sky droplets ฝนตกหลังฝน"),
    ("ท้องฟ้าและก้อนเมฆ", "ท้องฟ้าและก้อนเมฆ", "scenic blue sky fluffy clouds dramatic sunset sky landscape ท้องฟ้าและก้อนเมฆ"),
    ("พระพุทธรูปและหิ้งพระ", "พระพุทธรูปและสิ่งศักดิ์สิทธิ์", "golden Buddha statue Thai shrine incense candles flowers altar พระพุทธรูปสิ่งศักดิ์สิทธิ์"),
    ("ป้ายชื่อโรงเรียนและอนุสาวรีย์", "ป้ายชื่อโรงเรียนและสัญลักษณ์สถานศึกษา", "school entrance gate nameplate crest monument landmark building ป้ายชื่อโรงเรียน"),
    ("เค้กวันเกิดและงานเลี้ยงฉลอง", "เค้กและงานเลี้ยงฉลอง", "birthday cake lit candles celebration party dessert table เค้กงานเลี้ยงฉลอง"),
    ("การบริจาคโลหิตและตรวจสุขภาพ", "บริจาคโลหิตและตรวจสุขภาพ", "blood donation nurse medical checkup health screening mobile unit บริจาคโลหิตตรวจสุขภาพ"),
    ("ซ้อมดับเพลิงและอพยพหนีไฟ", "ซ้อมดับเพลิงและกู้ภัย", "fire drill extinguisher safety training firefighters smoke demonstration ซ้อมดับเพลิงหนีไฟ"),
    ("จราจรและการดูแลหน้าโรงเรียน", "จราจรและหน้าโรงเรียน", "school gate crosswalk traffic safety volunteer students arriving leaving หน้าโรงเรียนจราจร"),
    ("ประกวดร้องเพลงลูกทุ่งและหางเครื่อง", "เพลงลูกทุ่งและหางเครื่อง", "Thai luk thung country music singer colorful sequined dancers on stage เพลงลูกทุ่งหางเครื่อง"),
    ("เชิดสิงโตและมังกร", "เชิดสิงโตและมังกร", "Chinese lion dance dragon dance acrobatic performance red gold drums เชิดสิงโตมังกร"),
    ("เพ้นท์หน้าและแต่งหน้าเอฟเฟกต์", "เพ้นท์หน้าและแต่งหน้าแฟนซี", "colorful face painting glitter cheek art theatrical makeup closeup เพ้นท์หน้าแต่งหน้าแฟนซี"),
    ("แข่งขันทำอาหารและเชฟนักเรียน", "แข่งขันทำอาหาร", "culinary cooking contest student chefs plating gourmet dish judges แข่งขันทำอาหาร"),
    ("จัดสวนถาดและจัดดอกไม้", "จัดสวนถาดและจัดดอกไม้", "terrarium tray garden miniature plants floral arrangement contest จัดสวนถาดจัดดอกไม้"),
    ("บอร์ดเกมและการ์ดเกม", "บอร์ดเกมและการ์ดเกม", "tabletop board game cards dice students playing around table บอร์ดเกมการ์ดเกม"),
    ("สเก็ตบอร์ดและโรลเลอร์สเก็ต", "สเก็ตบอร์ดและกีฬาเอ็กซ์ตรีม", "skateboard rollerblade inline skates youth action sports สเก็ตบอร์ด"),
    ("แอโรบิกและออกกำลังกายรวม", "เต้นแอโรบิกและออกกำลังกาย", "large group doing aerobic fitness exercise dance outdoors together เต้นแอโรบิกออกกำลังกาย"),
    ("จรวดขวดน้ำและเครื่องบินกระดาษ", "จรวดขวดน้ำและสิ่งประดิษฐ์บิน", "water bottle rocket launch splashing sky science fair paper airplane จรวดขวดน้ำ"),
    ("โดรนและการบินจำลอง", "โดรนและอากาศยานจำลอง", "quadcopter drone RC model airplane flying demonstration STEM โดรนเครื่องบินจำลอง"),
    ("กล้องฟิล์มและภาพโพลารอยด์", "โพลารอยด์และภาพพิมพ์ที่ระลึก", "instant polaroid photo prints strings photo wall memories collage โพลารอยด์ภาพพิมพ์"),
    ("กล่องสุ่ม ตุ๊กตา และของสะสม", "ตุ๊กตาและของที่ระลึก", "cute plush toys dolls keychains gifts held by students ตุ๊กตาของที่ระลึก"),
    ("สัตว์เลี้ยง นก และธรรมชาติ", "สัตว์และธรรมชาติรอบโรงเรียน", "cat dog birds butterfly flowers nature wildlife spotted on campus สัตว์และธรรมชาติ"),
    ("รถบัสทัศนศึกษาและยานพาหนะ", "รถบัสและยานพาหนะ", "tour coach bus school van cars parked for excursion trip รถบัสทัศนศึกษา"),
    ("ธงชาติไทยโคลสอัพ", "ธงชาติไทย", "Thai national flag waving proudly in the wind against blue sky ธงชาติไทยโบกสะบัด"),
    ("พลุ ดอกไม้ไฟ และสายรุ้งกระดาษ", "พลุ เปเปอร์ชูต และเอฟเฟกต์ฉลอง", "confetti shower paper shoot fireworks smoke bomb colorful celebration พลุเปเปอร์ชูตฉลอง"),
    ("เวทีเปล่าและการจัดเตรียมแสง", "เวทีและสถานที่ก่อนเริ่มงาน", "empty auditorium stage chairs neatly arranged lighting test before event เวทีก่อนเริ่มงาน"),
    ("โต๊ะอาหารและบุฟเฟต์จัดเลี้ยง", "โต๊ะจัดเลี้ยงและอาหารว่าง", "catering buffet table snack boxes coffee break drinks neatly arranged จัดเลี้ยงอาหารว่าง"),
    ("รางวัลจับฉลากและของขวัญกองโต", "กองของขวัญและรางวัลจับฉลาก", "pile of wrapped gift boxes prizes bicycle appliances raffle stage ของขวัญจับฉลาก"),
    ("การแสดงโขนและหุ่นละครเล็ก", "โขนและศิลปะการแสดงชั้นสูง", "Thai Khon masked dance ornate headdress traditional theater performance โขนศิลปะการแสดง"),
    ("การแสดงกระบี่กระบอง / มวยไทยโบราณ", "กระบี่กระบองและมวยไทยโบราณ", "Thai krabi krabong sword martial arts traditional performance กระบี่กระบองมวยไทย"),
    ("วงดนตรีพื้นบ้านอีสาน / โปงลาง", "ดนตรีพื้นบ้านและโปงลาง", "Thai Isan folk music pong lang khaen traditional northeastern dance โปงลางดนตรีพื้นบ้าน"),
    ("เต้นบาสโลบ / รำวงย้อนยุค", "รำวงย้อนยุคและเต้นบาสโลบ", "Thai retro ramwong circle dance colorful vintage floral outfit รำวงย้อนยุคบาสโลบ"),
    ("การประกวดมารยาทไทย", "ประกวดมารยาทไทย", "Thai etiquette wai bowing posture contest graceful uniform ประกวดมารยาทไทย"),
    ("การคัดลายมือและประกวดเขียน", "คัดลายมือและประกวดเรียงความ", "Thai calligraphy handwriting essay writing competition neatly at desk คัดลายมือเรียงความ"),
    ("การแข่งขันคิดเลขเร็ว / A-Math / Crossword", "แข่งขัน A-Math และ Crossword", "Scrabble Crossword A-Math tile rack board academic competition แข่งขัน A-Math Crossword"),
    ("ห้องปฏิบัติการภาษาและโสตฯ", "ห้องปฏิบัติการภาษาและสตูดิโอ", "language lab headphones microphone recording podcast studio ห้องสตูดิโออัดเสียง"),
    ("การถ่ายทอดสด (Live Streaming)", "ทีมไลฟ์สดและออกอากาศ", "live stream broadcast switcher monitor camera OBS production desk ทีมไลฟ์สดออกอากาศ"),
    ("งานพิมพ์ 3 มิติ และเลเซอร์คัต", "เครื่องพิมพ์ 3 มิติและเมกเกอร์", "3D printer maker space prototype model engineering lab เครื่องพิมพ์ 3 มิติ"),
    ("กล้องจุลทรรศน์และตัวอย่างชีววิทยา", "กล้องจุลทรรศน์และชีววิทยา", "student looking through microscope biology specimen lab slides กล้องจุลทรรศน์ชีววิทยา"),
    ("ปฏิกิริยาเคมีและควันทดลอง", "การทดลองเคมีและโชว์วิทยาศาสตร์", "dramatic science show liquid nitrogen smoke fire colorful chemical reaction โชว์วิทยาศาสตร์เคมี"),
    ("งานปั้นดินเผาและประติมากรรม", "งานปั้นและประติมากรรม", "clay sculpting pottery sculpture ceramic art workshop งานปั้นประติมากรรม"),
    ("กราฟฟิตีและเพ้นท์กำแพง", "สตรีทอาร์ตและเพ้นท์กำแพง", "colorful mural wall painting street art graffiti students painting เพ้นท์กำแพงสตรีทอาร์ต"),
    ("ถ่ายภาพหมู่หน้าป้ายโรงเรียน", "ถ่ายภาพหน้าซุ้มและป้ายโรงเรียน", "group posing in front of school entrance sign arch landmark ถ่ายภาพหน้าป้ายโรงเรียน"),
    ("บรรยากาศห้องพักนักกีฬาและห้องแต่งตัว", "ห้องพักนักกีฬาและหลังเวที", "backstage dressing room locker room athletes preparing mirror หลังเวทีห้องพัก"),
    ("การเดินแบบชุดประจำภาค", "เดินแบบชุดประจำภาคไทย", "regional Thai dress fashion showcase north south isan central ชุดประจำภาคไทย"),
    ("พิธีบายศรีสู่ขวัญ / ผูกข้อมือ", "พิธีบายศรีสู่ขวัญและผูกข้อมือ", "Thai Baisi Su Khwan white cotton wrist tying blessing ceremony บายศรีสู่ขวัญผูกข้อมือ"),
    ("พิธีประดับเข็มและมอบเสื้อสามารถ", "พิธีประดับเข็มและมอบเกียรติยศ", "pinning emblem badge blazer sash induction honor ceremony พิธีประดับเข็ม"),
    ("กิจกรรมแลกเปลี่ยนวัฒนธรรมนานาชาติ", "นักเรียนแลกเปลี่ยนและนานาชาติ", "international exchange students foreign teachers cross-cultural event แลกเปลี่ยนนานาชาติ"),
    ("เยี่ยมชมบูธและทดลองเล่น", "ผู้เข้าชมร่วมสนุกตามบูธ", "visitors students trying interactive game booth smiling crowd เยี่ยมชมร่วมสนุกตามบูธ"),
    ("การแจกของรางวัลและของที่ระลึก", "แจกของรางวัลและของที่ระลึก", "handing out giveaway prizes merchandise tote bags souvenirs แจกของรางวัลที่ระลึก"),
    ("พรมแดงและจุดถ่ายภาพแบ็กดรอป", "จุดถ่ายภาพพรมแดงและแบ็กดรอป", "students posing neatly in front of event step-and-repeat photo wall backdrop ถ่ายรูปหน้าแบ็กดรอป"),
    ("ซุ้มโค้งลูกโป่งและทางเข้างาน", "ซุ้มทางเข้างานและตกแต่งสถานที่", "decorated entrance arch balloons ribbons welcoming banners ทางเข้างานซุ้มลูกโป่ง"),
    ("เงาและแสงลอดอาคาร", "แสงเงาและสถาปัตยกรรม", "architectural shadows sunlight beams corridor minimal aesthetic แสงเงาสถาปัตยกรรม"),
    ("บรรยากาศช่วงพักและรอคิว", "บรรยากาศรอคิวและช่วงพัก", "students sitting resting waiting in line chatting casually between events รอคิวและพักผ่อน"),
    ("การจับมือและแสดงความยินดี", "จับมือและแสดงความยินดี", "warm handshake congratulating sportsmanship after match or award จับมือแสดงความยินดี"),
    ("ถือไมโครโฟนสัมภาษณ์", "สัมภาษณ์และรายการข่าวโรงเรียน", "student reporter interviewing friend with microphone school news สัมภาษณ์ข่าวโรงเรียน"),
    ("ถือป้ายคะแนนและชูป้ายเชียร์", "ชูป้ายเชียร์และให้กำลังใจ", "fans holding LED light sign cheering board fanclub support ชูป้ายเชียร์แฟนคลับ"),
    ("พัดมือ พัดลม และคลายร้อน", "บรรยากาศคลายร้อนกลางแจ้ง", "students using handheld mini fan paper fan wiping sweat sunny day พัดลมคลายร้อน"),
    ("ปิกนิกและนั่งเสื่อในสนาม", "นั่งเสื่อและพักผ่อนในสนาม", "students sitting on picnic mat lawn under shade trees relaxing นั่งเสื่อพักผ่อนในสนาม"),
    ("สะพายกระเป๋านักเรียนและกลับบ้าน", "บรรยากาศเลิกเรียนและกลับบ้าน", "students carrying backpacks walking out school gate afternoon เลิกเรียนกลับบ้าน"),
    ("มุมถ่ายรูปหน้ากระจก", "ถ่ายรูปหน้ากระจก", "mirror selfie reflection photo stylish student pose ถ่ายรูปหน้ากระจก"),
    ("การวาดภาพล้อเลียนและเพ้นท์กระเป๋า", "เวิร์กชอปเพ้นท์กระเป๋าและงานศิลป์", "tote bag painting caricature drawing creative art booth เพ้นท์กระเป๋าผ้า"),
    ("ดนตรีโฟล์คซองและอะคูสติก", "ดนตรีอะคูสติกและโฟล์คซอง", "unplugged acoustic folk song guitar cajon intimate outdoor music โฟล์คซองอะคูสติก"),
    ("การแสดงเชียร์ลีดเดอร์ต่อตัว", "เชียร์ลีดเดอร์ต่อตัวและกายกรรม", "cheerleading pyramid stunt flyer lifted high in the air acrobatics เชียร์ลีดเดอร์ต่อตัว"),
    ("ขบวนรถบุปผชาติและรถแห่", "ขบวนรถตกแต่งและรถแห่", "decorated parade float truck floral vehicle colorful school parade รถขบวนพาเหรด"),
    ("การตีกลองสะบัดชัย / กลองศึก", "กลองสะบัดชัยและการแสดงกลอง", "Thai traditional war drum sabatchai energetic drumming show กลองสะบัดชัย"),
    ("พิธีเปิดไฟและจุดคบเพลิงกีฬาสี", "จุดคบเพลิงกีฬาสี", "lighting Olympic style sports day torch flame runner ceremony จุดคบเพลิงกีฬาสี"),
    ("นักวิ่งถือคบเพลิง", "วิ่งคบเพลิง", "athlete running holding burning torch flame stadium opening วิ่งถือคบเพลิง"),
    ("การแข่งขันกระโดดเชือกหมู่", "กระโดดเชือกหมู่", "group team jump rope skipping competition outdoor court กระโดดเชือกหมู่"),
    ("การแข่งขันวิ่งเปรี้ยว", "วิ่งเปรี้ยว", "Thai traditional running relay passing cloth around pole game วิ่งเปรี้ยว"),
    ("การแข่งขันกินวิบาก / เกมฮาเฮ", "เกมวิบากและกิจกรรมฮาเฮ", "funny obstacle course eating game flour balloon popping laugh เกมวิบากฮาเฮ"),
    ("กีฬาฟุตบอลหญิง / วอลเลย์บอลหญิง", "การแข่งขันกีฬาประเภททีมหญิง", "female student athletes competing intensely on court or grass field กีฬาประเภททีมหญิง"),
    ("การแข่งขันกีฬาอาจารย์และบุคลากร", "กีฬาครูและบุคลากร", "teachers faculty playing friendly sports match laughing together กีฬาครูบุคลากร"),
    ("การถ่ายภาพหมู่ผู้บริหารและแขกผู้มีเกียรติ", "ผู้บริหารและแขกผู้มีเกียรติ", "VIP guests school executives formal group photo on stage ผู้บริหารแขกผู้มีเกียรติ"),
    ("การมอบของที่ระลึกให้วิทยากร", "มอบของที่ระลึกให้วิทยากร", "presenting gift basket souvenir to guest speaker lecturer on stage มอบของที่ระลึกวิทยากร"),
    ("นิทรรศการหนังสือและร้านหนังสือ", "งานสัปดาห์หนังสือและร้านหนังสือ", "book fair bookshelves browsing books reading festival สัปดาห์หนังสือ"),
    ("การประกวดตอบคำถามภาษาอังกฤษ / Spelling Bee", "แข่งขันภาษาอังกฤษและ Spelling Bee", "English speech spelling bee competition stage microphone แข่งขันภาษาอังกฤษ"),
    ("ห้องเรียนดนตรีและห้องซ้อม", "ห้องซ้อมดนตรีและซ้อมการแสดง", "rehearsal studio practicing band instruments dance choreography ห้องซ้อมดนตรีซ้อมเต้น"),
    ("ซ้อมขบวนพาเหรดและซ้อมสแตนด์", "บรรยากาศฝึกซ้อมก่อนวันงาน", "students rehearsing parade marching or cheering stand practice in casual clothes ฝึกซ้อมก่อนวันงาน"),
    ("การตกแต่งห้องเรียนและซุ้มวันสำคัญ", "ตกแต่งห้องเรียนและบอร์ดวันสำคัญ", "decorated classroom garlands paper cutouts colorful bulletin board ตกแต่งห้องเรียน"),
    ("ภาพรวมโรงเรียนมุมสูง / แลนด์สเคป", "ภูมิทัศน์และมุมกว้างโรงเรียน", "wide scenic campus architecture trees sky school grounds landscape ภูมิทัศน์โรงเรียน"),
    ("บรรยากาศงานเลี้ยงอำลา / พรอม", "งานเลี้ยงอำลาและราตรี", "evening formal prom farewell dinner banquet party dresses suits งานเลี้ยงราตรีอำลา"),
    ("ซุ้มถ่ายภาพ 360 องศาและโฟโต้บูธ", "โฟโต้บูธและจุดถ่ายภาพพิเศษ", "photo booth strip props camera lighting fun poses โฟโต้บูธ"),
    ("การเขียนป้ายข้อความและโพสต์อิท", "บอร์ดข้อความและโพสต์อิท", "colorful sticky notes message board wishes written by students บอร์ดโพสต์อิทข้อความ"),
    ("ภาพเงาฝีเท้าและการเคลื่อนไหว", "ภาพศิลปะแสงเงาและเคลื่อนไหว", "artistic motion blur footsteps running shoes dynamic trail ศิลปะความเคลื่อนไหว"),
    ("มุมสูงสแตนด์เชียร์และสนาม", "มุมสูงสนามและสแตนด์เชียร์", "elevated overview of cheering stands colorful stadium field มุมสูงสแตนด์เชียร์"),
    ("การประกวดแต่งกายสร้างสรรค์", "ประกวดแต่งกายสร้างสรรค์", "creative themed costume contest judging on stage applause ประกวดแต่งกายสร้างสรรค์"),
    ("บูธตรวจวัดและกิจกรรมสุขศึกษา", "กิจกรรมสุขศึกษาและป้องกันโรค", "health awareness booth nutrition exercise poster demonstration กิจกรรมสุขศึกษา"),
    ("โครงการรณรงค์ต่อต้านยาเสพติด", "รณรงค์ต่อต้านยาเสพติด", "anti-drug campaign march white shirts banners school rally รณรงค์ต่อต้านยาเสพติด"),
    ("พิธีสวนสนามลูกเสือ", "พิธีสวนสนามลูกเสือและยุวกาชาด", "formal scout marching parade inspection saluting flags สวนสนามลูกเสือ"),
    ("การผูกเงื่อนและสร้างค่ายพักแรม", "ทักษะลูกเสือและผูกเงื่อน", "scouts tying rope knots pitching camping tent bamboo tower ทักษะลูกเสือผูกเงื่อน"),
    ("การแสดงมายากลและละครใบ้", "มายากลและละครใบ้", "magic trick pantomime mime comedy stage entertainment มายากลละครใบ้"),
    ("ซุ้มดูดวงและเกมทายใจ", "ซุ้มดูดวงและเกมทายใจ", "fun fortune telling tarot card activity booth school festival ซุ้มดูดวง"),
    ("บ้านผีสิงและซุ้มสยองขวัญ", "ซุ้มบ้านผีสิงและเขาวงกต", "haunted house dark spooky booth horror props school fair บ้านผีสิง"),
    ("วงออร์เคสตราและเครื่องสาย", "วงเครื่องสายและดนตรีคลาสสิก", "violin cello flute classical ensemble orchestral performance วงเครื่องสายไวโอลิน"),
    ("การแสดงเปิดสนามกีฬาสี", "การแสดงเปิดสนามกีฬาสี", "grand opening field performance mass dance synchronized choreography แสดงเปิดสนามกีฬาสี"),
    ("การมอบธงเจ้าภาพและพิธีปิด", "พิธีปิดและส่งมอบธง", "closing ceremony flag handover extinguishing flame finale พิธีปิดส่งมอบธง"),
    ("ภาพเบื้องหลังกองอำนวยการ", "กองอำนวยการและศูนย์ประสานงาน", "command center headquarters tent walkie talkies laptops organizing กองอำนวยการ"),
    ("การเซ็นสมุดเยี่ยมและลงนามถวายพระพร", "ลงนามถวายพระพรและสมุดเยี่ยม", "signing formal royal blessing guestbook pen velvet table ลงนามถวายพระพร"),
    ("ภาพถ่ายเอกสารใบเกียรติบัตร", "ใบเกียรติบัตรและประกาศนียบัตร", "close-up certificate diploma award paper school emblem ใบเกียรติบัตร"),
    ("บรรยากาศตอนเย็นหลังเลิกงาน", "บรรยากาศหลังจบกิจกรรม", "post-event cleanup sunset tired smiling crew packing up หลังจบกิจกรรม"),
    ("การแสดงเชียร์ของคณะสี", "การแสดงโชว์คณะสี", "colorful team showcase synchronized cheering performance field โชว์คณะสี"),
    ("มุมภาพผ่านเลนส์เทเลโฟโต้ (Candid ระยะไกล)", "ภาพแคนดิดระยะไกล", "compressed telephoto candid portrait from afar soft background blur แคนดิดระยะไกล"),
    ("กลุ่มนักเรียนเชียร์ข้างขอบสนาม", "กองเชียร์ติดขอบสนาม", "students standing along field fence cheering watching sports match กองเชียร์ขอบสนาม"),
    ("การจัดแถวและเดินเข้าสู่สนาม", "เดินแถวเข้าสู่สนาม", "students marching in tidy lines entering stadium field ceremony เดินแถวเข้าสนาม"),
    ("ภาพหมู่นักเรียนหน้าเวที", "ภาพหมู่หน้าเวที", "group of students posing together in front of decorated stage ภาพหมู่หน้าเวที"),
    ("การแจกเหรียญและคล้องคอผู้ชนะ", "คล้องเหรียญรางวัลให้ผู้ชนะ", "presenter placing gold silver bronze medal around athlete neck คล้องเหรียญรางวัล"),
    ("ภาพหมู่ทีมสภานักเรียนและโสตฯ", "ภาพหมู่สภานักเรียนและทีมโสตฯ", "student council and photography media team group photo cameras lanyards ภาพหมู่สภาและโสตฯ"),
    ("บรรยากาศการแจกรางวัลบนโพเดียม", "โพเดียมรับรางวัลชนะเลิศ", "1st 2nd 3rd place winners standing on sports podium raising medals โพเดียมรับรางวัล"),
    ("ของตกแต่งงานและพู่เชียร์", "พร็อพและอุปกรณ์เชียร์", "colorful pom poms balloons garlands ribbons props closeup อุปกรณ์เชียร์"),
]

# Helper tags for colors & tones — boost semantic search without ever stealing primary_category
COLOR_MOOD_TAGS: List[Tuple[str, str, str]] = [
    ("โทนสีแดง / คณะสีแดง", "สีและบรรยากาศ", "red color shirts red flags red theme สีแดงคณะสีแดง"),
    ("โทนสีน้ำเงิน / ฟ้า / คณะสีฟ้า", "สีและบรรยากาศ", "blue cyan color shirts blue flags blue theme สีน้ำเงินสีฟ้าคณะสีฟ้า"),
    ("โทนสีเหลือง / ทอง / คณะสีเหลือง", "สีและบรรยากาศ", "yellow gold color shirts flags yellow theme สีเหลืองสีทองคณะสีเหลือง"),
    ("โทนสีเขียว / คณะสีเขียว", "สีและบรรยากาศ", "green emerald color shirts flags green theme สีเขียวคณะสีเขียว"),
    ("โทนสีม่วง / คณะสีม่วง", "สีและบรรยากาศ", "purple violet lavender color shirts flags theme สีม่วงคณะสีม่วง"),
    ("โทนสีชมพู / คณะสีชมพู", "สีและบรรยากาศ", "pink rose pastel magenta shirts flags theme สีชมพูคณะสีชมพู"),
    ("โทนสีส้ม / คณะสีส้ม", "สีและบรรยากาศ", "orange amber color shirts flags orange theme สีส้มคณะสีส้ม"),
    ("โทนสีขาว / สะอาดตา", "สีและบรรยากาศ", "white bright crisp clean outfit theme สีขาว"),
    ("โทนสีดำ / เท่ขรึม", "สีและบรรยากาศ", "black dark dramatic sleek outfit lighting สีดำ"),
    ("หลากสีสันสดใส", "สีและบรรยากาศ", "multicolor rainbow vibrant festive colorful scene หลากสีสันสดใส"),
]

FALLBACK_DYNAMIC_CATEGORY = "บริบทเฉพาะอื่นๆ (AI แยกกลุ่มอัตโนมัติ)"
FALLBACK_DYNAMIC_GROUP = "AI ค้นพบอัตโนมัติ (บริบทเฉพาะ)"
