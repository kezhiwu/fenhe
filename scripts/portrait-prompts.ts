// 导出人物立绘的 AI 生图提示词（给 Midjourney / GPT 图像 / Flux / 即梦 等外部工具用）
// 用法：npx vite-node scripts/portrait-prompts.ts > /tmp/prompts.json
// 名人按史书、演义的外貌记载手写（FAMOUS_DESC）；其余人物史书无外貌记载，按游戏内程序画像描述，可自由改。
import { pinyin } from 'pinyin-pro';
import { newGame } from '../src/engine/game';
import { surnameOf, turnOf } from '../src/engine/util';
import { describeLook, lookOf, TRIBE_OF } from '../src/ui/portrait';

type Desc = { age?: number; role?: [string, string]; src: string; zh?: string; en?: string; addZh?: string; addEn?: string };

// —— 名人外貌：出处 + 中文要点 + 英文描述 ——
const FAMOUS_DESC: Record<string, Desc> = {
  caocao: { age: 45, role: ['warlord and imperial chancellor', '军阀、汉丞相'], src: '《世说新语·容止》注引《魏氏春秋》"武王姿貌短小，而神明英发"；演义第一回"身长七尺，细眼长髯"', zh: '身材短小、其貌不扬而目光锐利有神、细长眼、长髯、黑色进贤冠、深色朝服、神情沉稳多谋', en: 'short in stature with plain features but brilliant piercing eyes, narrow eyes, long beard, black Han official cap, dark formal court robe, shrewd composed expression' },
  liubei: { age: 40, role: ['warlord, later emperor of Shu Han', '军阀，后为蜀汉皇帝'], src: '《三国志·先主传》"身长七尺五寸，垂手下膝，顾自见其耳"；演义第一回"两耳垂肩，双手过膝……面如冠玉，唇若涂脂"', zh: '耳垂极大垂向肩头、双臂很长、面如冠玉、唇红、短须、神情温和仁厚、喜怒不形于色、进贤冠、深青色袍', en: 'remarkably large earlobes hanging toward the shoulders, very long arms, fair jade-like complexion, red lips, short neat beard, kind composed expression that hides his emotions, Han official cap, dark blue-green robe' },
  guanyu: { age: 40, src: '《三国志·关羽传》"羽美须髯，故亮谓之髯"；演义第一回"身长九尺，髯长二尺；面如重枣，唇若涂脂；丹凤眼，卧蚕眉"', zh: '面如重枣（深红脸）、丹凤眼、卧蚕眉、垂到胸前的极长美髯、绿头巾、绿锦战袍罩铠甲、神情威严', en: 'deep jujube-red face, upswept phoenix eyes, thick silkworm-shaped eyebrows, magnificent very long black beard flowing down to the chest, green headscarf, green brocade battle robe over lamellar armor, stern dignified expression' },
  zhangfei: { age: 35, src: '演义第一回"身长八尺，豹头环眼，燕颔虎须，声若巨雷，势如奔马"（正史无外貌记载）', zh: '豹头（头颅宽大）、环眼（圆睁大眼）、燕颔（宽下巴）、虎须（钢针般的络腮胡）、面色黝黑、怒喝神情、黑头巾、铁甲', en: 'broad leopard-like head, huge round glaring eyes, wide swallow-like jaw, bristling tiger whiskers, dark weathered skin, roaring fierce expression, black cloth headwrap, iron lamellar armor' },
  zhugeliang: { role: ['chancellor and strategist', '丞相、谋士'], src: '《三国志·诸葛亮传》"身长八尺……容貌甚伟"；裴启《语林》"葛巾，毛扇，指麾三军"；演义第三十八回"面如冠玉，头戴纶巾，身披鹤氅"', zh: '身形高大、面如冠玉、目光沉静睿智、修整的短须、纶巾、白色鹤氅、手执白羽扇、神态从容', en: 'tall and imposing, fair jade-like face, calm wise eyes, neatly trimmed short beard, silk guanjin scarf cap, white crane-feather cloak, holding a white feather fan, serene confident expression' },
  sunquan: { role: ['ruler of Wu', '吴主'], src: '《三国志·吴主传》注引《江表传》"方颐大口，目有精光"；刘琬语"形貌奇伟，骨体不恒"；演义写其"碧眼紫髯"', zh: '方下巴、阔口、目光炯炯的碧色眼睛、紫色胡须、形貌奇伟、高冠、深红袍服', en: 'square jaw, wide mouth, piercing bright green eyes, purple-tinged beard, unusual imposing features, tall noble crown, deep red robe' },
  sunce: { age: 23, role: ['young warlord', '少年军阀'], src: '《三国志·孙策传》"策为人，美姿颜，好笑语，性阔达听受"', zh: '英俊少年、笑容爽朗、剑眉、无须、红缨铁盔、铁甲、意气风发', en: 'strikingly handsome young man, open cheerful smile, bold straight brows, clean-shaven, iron helmet with red plume, lamellar armor, energetic daring air' },
  zhouyu: { role: ['commander-in-chief of Wu', '东吴大都督'], src: '《三国志·周瑜传》"瑜长壮有姿貌"；时谚"曲有误，周郎顾"', zh: '身材高大健壮、容貌俊美、八字胡、文雅风流、武冠、深色袍罩轻甲', en: 'tall, sturdy and strikingly handsome, thin mustache, refined elegant bearing, Han military cap, dark robe over light armor' },
  lvbu: { src: '《三国志·吕布传》"便弓马，膂力过人，号为飞将"；演义第三回"头戴三叉束发紫金冠，体挂西川红锦百花袍，身披兽面吞头连环铠"（雉翎为戏曲形象）', zh: '高大魁伟、英俊冷傲、无须、三叉束发紫金冠插两根长雉翎、红锦百花袍、兽面吞头连环铠', en: 'tall powerful warrior, handsome cold arrogant face, clean-shaven, purple-gold three-pronged crown with two long pheasant tail feathers, red flower-patterned brocade robe, beast-faced interlocking armor' },
  zhaoyun: { src: '《三国志·赵云传》注引《云别传》"云身长八尺，姿颜雄伟"', zh: '身材高大、姿颜雄伟英俊、无须、银白头盔与铠甲、白色战袍、神情沉着', en: 'tall, heroic handsome face, clean-shaven, silver-white helmet and armor, white battle robe, calm brave expression' },
  machao: { src: '演义第十回"面如冠玉，眼若流星，虎体猿臂，彪腹狼腰"（正史无外貌记载）', zh: '面如冠玉、目若流星、体格矫健、银盔白袍、狮头兽面护心、西凉骑将', en: 'fair jade-like handsome face, bright shooting-star eyes, athletic tiger-like build, silver helmet with lion crest, white robe over silver armor, northwestern cavalry general' },
  huangzhong: { age: 60, src: '演义第五十三回写其"年近六旬"，以老当益壮著称（正史无外貌记载）', zh: '老将、须发皆白、长白髯、精神矍铄、红缨铁盔、铠甲、背负长弓', en: 'elderly veteran general, white hair and long white beard, vigorous fierce eyes, iron helmet with red plume, lamellar armor, longbow on his back' },
  dianwei: { src: '《三国志·典韦传》"形貌魁梧，旅力过人"，好持大双戟', zh: '魁梧巨汉、面色黝黑、圆睁怒目、浓密虬髯、黑头巾、铁甲、肩扛双戟', en: 'huge burly man, dark weathered skin, round glaring eyes, thick bristly beard, black headwrap, iron armor, a pair of heavy halberds over his shoulders' },
  xuchu: { src: '《三国志·许褚传》"长八尺余，腰大十围，容貌雄毅，勇力绝人"', zh: '身材极高、腰粗十围、宽脸横肉、神情刚毅憨直、短须、铁甲', en: 'giant of a man with an enormous waist, broad fleshy face, resolute stern expression, short beard, iron armor, raw physical strength' },
  xiahoudun: { src: '《三国志·夏侯惇传》"从征吕布，为流矢所中，伤左目"；注引《魏略》军中号"盲夏侯"', zh: '左眼失明带疤（可戴眼罩）、浓眉、短须、铁盔、铠甲、刚烈神情', en: 'blinded left eye with a scar or eye patch, thick fierce brows, short beard, iron helmet, lamellar armor, tough fiery expression' },
  ganning: { src: '《三国志·甘宁传》注引《吴书》"负毦带铃，民闻铃声，即知是宁"；少为游侠，侍从皆衣锦绣', zh: '游侠出身的悍将、头插羽饰、腰挂铜铃、锦绣衣袍罩甲、八字胡、桀骜不驯', en: 'former river raider turned general, feather ornaments in his hair, bronze bells hanging from his belt, embroidered brocade clothing over armor, mustache, wild defiant grin' },
  taishici: { src: '《三国志·太史慈传》"长七尺七寸，美须髯，猿臂善射，弦不虚发"', zh: '身材挺拔、美须髯、双臂修长、铁盔铠甲、背负长弓', en: 'tall and upright, handsome full beard, unusually long arms, iron helmet and armor, a longbow and quiver on his back' },
  chengyu: { src: '《三国志·程昱传》"长八尺三寸，美须髯"', zh: '身材很高、美须长髯、进贤冠、深色袍、神情刚戾', en: 'very tall, handsome long beard, Han scholar-official cap, dark robe, stern hard expression' },
  cuiyan: { src: '《三国志·崔琰传》"声姿高畅，眉目疏朗，须长四尺，甚有威重"', zh: '眉目疏朗、极长的胡须（须长四尺）、仪态威严、进贤冠、朝服', en: 'clear open brows and bright eyes, extremely long beard reaching the waist, grave dignified bearing, Han scholar-official cap, formal robe' },
  liubiao: { src: '《三国志·刘表传》"长八尺余，姿貌甚伟"', zh: '身材高大、仪表堂堂、长须、儒雅、进贤冠、州牧袍服', en: 'tall, stately and handsome, long beard, refined scholarly air, Han official cap, provincial governor\'s robe' },
  gongsunzan: { src: '《三国志·公孙瓒传》"有姿仪，大音声"；《后汉书》载其选善射之士乘白马，号"白马义从"', zh: '仪表俊伟、声如洪钟、白缨铁盔、铠甲、白色战袍', en: 'handsome commanding presence, booming voice, iron helmet with white plume, lamellar armor, white cloak of his white-horse cavalry' },
  yuanshao: { src: '《三国志·袁绍传》"绍有姿貌威容，能折节下士"', zh: '相貌英俊、威仪庄重、长须、四世三公的贵胄气度、高冠华服', en: 'handsome, dignified and majestic, long beard, proud aristocratic bearing, tall noble cap, rich brocade robe' },
  dongzhuo: { src: '《后汉书·董卓传》"卓素充肥"，死后守尸吏"然火置卓脐中"', zh: '极其肥胖、满脸横肉、细眼凶狠、络腮胡、华贵相国袍服、骄横残暴', en: 'extremely obese, heavy fleshy face, cruel narrow eyes, full beard, luxurious chancellor\'s robe, arrogant brutal expression' },
  simayi: { age: 50, role: ['statesman and commander of Wei', '曹魏重臣、统帅'], src: '《晋书·宣帝纪》"闻有狼顾相……令反顾，面正向后而身不动"', zh: '长脸、细长眼目光阴沉、山羊须、深沉隐忍、可画回首侧视的"狼顾"姿态、进贤冠、深色朝服', en: 'long face, narrow watchful eyes with a guarded calculating look, goatee, patient inscrutable expression, head turned back over the shoulder in a "wolf glance", Han official cap, dark court robe' },
  pangtong: { src: '《三国志·庞统传》"统少时朴钝"；演义第五十七回"浓眉掀鼻，黑面短髯，形容古怪"', zh: '浓眉、朝天鼻、面色黝黑、短须、相貌古怪、纶巾、朴素袍服、目光机敏', en: 'thick eyebrows, upturned nose, dark face, short beard, odd homely features, silk scarf cap, plain scholar\'s robe, sharp clever eyes' },
  zhangsong: { src: '《三国志·刘璋传》注引《益部耆旧杂记》"松为人短小，放荡不治节操"；演义第六十回"额钁头尖，鼻偃齿露，身短不满五尺"', zh: '身材矮小、额头突出头顶尖、塌鼻、龅牙、其貌不扬但目光精明、进贤冠', en: 'very short man, protruding forehead and pointed head, flat nose, buck teeth, homely but shrewd sharp eyes, Han official cap, scholar\'s robe' },
  wangcan: { src: '《三国志·王粲传》"表以粲貌寝而体弱通侻，不甚重也"', zh: '相貌平平、身体瘦弱、文人气质、进贤冠、素袍', en: 'plain unremarkable looks, thin frail body, literary scholar\'s air, Han scholar cap, simple robe' },
  maliang: { src: '《三国志·马良传》"马氏五常，白眉最良。良眉中有白毛，故以称之"', zh: '眉中夹白毛（白眉）、清秀儒雅、进贤冠、素袍', en: 'distinctive eyebrows streaked with white hairs, refined scholarly face, Han official cap, scholar\'s robe' },
  sunjian: { src: '《三国志·孙破虏传》注引《吴书》"容貌不凡，性阔达"；正文"坚常著赤罽帻"；演义第二回"广额阔面，虎体熊腰"', zh: '宽额阔面、虎体熊腰、红色毡头巾（赤罽帻）、铁甲、英武豪迈', en: 'broad forehead and wide face, powerful tiger-like build, red felt headscarf, lamellar armor, bold heroic bearing' },
  zumao: { src: '《三国志·孙破虏传》孙坚被围，"脱帻令亲近将祖茂著之"以引开追兵', addZh: '头戴孙坚的红色毡头巾', addEn: 'wearing his lord\'s red felt headscarf' },
  lusu: { src: '《三国志·鲁肃传》注引《吴书》"肃体貌魁奇，少有壮节，好为奇计"', zh: '体格魁梧、相貌奇伟、宽厚稳重、短须、进贤冠、深色袍', en: 'big sturdy build, unusual striking features, broad-minded steady expression, short beard, Han official cap, dark robe' },
  zhugejin: { src: '《三国志·诸葛恪传》"恪父瑾面长似驴"', zh: '脸很长、温厚谨慎、长须、进贤冠、朝服', en: 'notably very long face, gentle cautious expression, long beard, Han official cap, formal robe' },
  zhangzhao: { age: 55, src: '《三国志·张昭传》注引《吴书》"昭容貌矜严，有威风"', zh: '容貌庄严、不苟言笑、须发斑白、长须、进贤冠、朝服', en: 'severe dignified face, unsmiling, graying hair and long beard, Han official cap, formal robe' },
  yuejin: { src: '《三国志·乐进传》"容貌短小，以胆烈从太祖"', addZh: '身材矮小但胆气刚烈', addEn: 'small and short in stature but fearless and fierce' },
  mateng: { age: 50, src: '《三国志·马超传》注引《典略》"腾为人长八尺余，身体洪大，面鼻雄异，而性贤厚，人多敬之"', zh: '身材高大魁伟、高鼻大脸、面相雄异、性情宽厚、西凉铁甲、毛皮镶边披风', en: 'very tall and massive, large striking face with a prominent nose, kindly generous expression, northwestern iron armor and fur-trimmed cloak' },
  caozhang: { src: '《三国志·任城王传》太祖"持彰须曰：\'黄须儿竟大奇也！\'"', zh: '年轻悍将、黄色胡须、善射体格、铁盔铠甲', en: 'young fierce general, yellowish-blond beard, strong archer\'s build, iron helmet, lamellar armor' },
  xunyu: { src: '《后汉书·祢衡传》祢衡讥"文若可借面吊丧"（言其仪容可观）；后世有"荀令留香"之说', zh: '容貌俊美、气质清雅端庄、短须、进贤冠、素色朝服', en: 'exceptionally handsome, refined elegant bearing, short neat beard, Han scholar-official cap, plain court robe' },
  yuanshang: { src: '《三国志·袁绍传》"绍爱少子尚，貌美，欲以为后"', zh: '年轻俊美的世家公子、短髭、华服罩甲', en: 'handsome young aristocrat, light mustache, rich brocade robe over armor, proud expression' },
  zhangjiao: { age: 45, role: ['leader of the Yellow Turban rebellion', '黄巾首领、太平道"大贤良师"'], src: '《后汉书·皇甫嵩传》太平道"师持九节杖为符祝"，信徒"皆著黄巾为标帜"', zh: '道首、长须、黄头巾、黄色道袍、手持九节杖、神情肃穆神秘', en: 'Taoist cult leader, long beard, yellow headscarf and yellow Taoist robe, holding a nine-knotted staff, solemn mysterious expression' },
  zhanglu: { src: '《三国志·张鲁传》"以鬼道教民，自号师君"（五斗米道）', addZh: '五斗米道师君、道冠道袍', addEn: 'leader of the Five Pecks of Rice Taoist sect, Taoist crown and robe' },
  menghuo: { src: '《三国志·诸葛亮传》注引《汉晋春秋》七擒七纵；演义写其头戴嵌宝紫金冠、身披红锦袍', zh: '南中部族首领、面色黝黑、虬须、粗犷豪迈、嵌宝紫金冠、缨络红锦袍、兽牙项链', en: 'chieftain of the southwestern Nanzhong tribes, dark skin, bristly beard, rugged bold face, jeweled purple-gold crown, red brocade robe with tassels, beast-tooth necklace' },
  zhurong: { age: 30, role: ['woman warrior of the Nanzhong tribes', '南中女将'], src: '演义虚构人物（第九十回），孟获之妻，善使飞刀', zh: '南中女将、英武美丽、发间插羽饰、金色鳞甲、背插飞刀、目光自信', en: 'fierce beautiful woman warrior of the southwestern tribes, feathers in her hair, golden scale armor, throwing knives strapped at her back, bold confident gaze' },
  diaochan: { age: 16, role: ['young singer-dancer of a minister\'s household', '王允府中歌伎'], src: '演义虚构人物，第八回写其"年方二八，色伎俱佳"', zh: '十六岁少女、绝色、柳叶眉、杏眼、高髻步摇、汉代曲裾深衣、披帛、温婉而若有所思', en: 'sixteen-year-old young woman of legendary beauty, willow-leaf brows, almond eyes, high hair bun with dangling hairpins, Han dynasty wrapped silk robe with silk shawl, gentle yet knowing expression' },
  zhoucang: { src: '演义虚构人物，第二十八回"板肋虬髯，形貌甚伟"', zh: '黑脸、虬髯、身材魁伟、皮甲、忠勇神情', en: 'dark-faced burly man, curly bristly beard, massive frame, rough leather armor, loyal fierce expression' },
  wutugu: { role: ['king of a southwestern tribal kingdom', '乌戈国主'], src: '演义虚构人物（第九十回）"身长丈二，不食五谷，以生蛇恶兽为饭；身有鳞甲，刀箭不能侵"，率藤甲兵', zh: '巨人般身躯、皮肤粗糙如鳞、凶猛狰狞、身披藤甲', en: 'giant of a man with rough scaly skin, savage fearsome face, armor woven from rattan vines' },
  mulu: { role: ['shaman king of the southwestern tribes', '南中巫王'], src: '演义虚构人物（第九十回），骑白象、能驱虎豹豺狼', zh: '南中巫王、身挂金珠缨络、手摇铜铃、神秘凶悍', en: 'tribal shaman king, gold and pearl ornaments, shaking a bronze bell, mysterious menacing expression' },
  huaxiong: { src: '演义第五回"身长九尺，虎体狼腰，豹头猿臂"', zh: '高大、豹头、虎体狼腰、长臂、西凉铁甲、骄横神情', en: 'very tall, leopard-like head, tiger-like body with a narrow wolf waist, long arms, northwestern iron armor, arrogant fierce face' },
  wenchou: { src: '演义写其"身长八尺，面如獬豸"', zh: '面目狰狞如獬豸、虬须、重铁甲', en: 'fearsome face like a mythical xiezhi beast, bristly beard, heavy iron armor' },
  luzhi: { src: '《后汉书·卢植传》"身长八尺二寸，音声如钟"', zh: '身材高大、声如洪钟、长须、儒将、进贤冠、朝服', en: 'tall, deep bell-like voice, long beard, scholar-general, Han official cap, formal robe' },
  weiyan: { src: '演义第四十一回写其"面如重枣，目若朗星"（正史无外貌记载）', zh: '面色深红、目光明亮凌厉、桀骜、铁盔铠甲', en: 'dark red face, bright piercing eyes, proud defiant expression, iron helmet, lamellar armor' },
  zhoutai: { src: '《三国志·周泰传》注引《江表传》孙权令周泰解衣，"手自指其创痕"', zh: '面颈布满旧刀疤、坚毅忠勇、短须、铠甲', en: 'face and neck covered in old battle scars, steadfast loyal expression, short beard, lamellar armor' },
  yanghu: { age: 50, src: '《晋书·羊祜传》"在军常轻裘缓带，身不被甲"', zh: '儒雅统帅、轻裘缓带、不披甲、短须、进贤冠、神情仁厚', en: 'gentle refined commander in a light fur robe and loose sash instead of armor, short beard, Han official cap, calm benevolent face' },
  duyu: { age: 55, src: '《晋书·杜预传》"身不跨马，射不穿札"，自称有"《左传》癖"', zh: '文士统帅、长须、进贤冠、手持竹简、神情沉思', en: 'scholar-commander who could neither ride nor shoot well, long beard, Han official cap, holding a bamboo scroll, thoughtful learned expression' },
  simayan: { role: ['founding emperor of Jin', '晋武帝'], src: '《晋书·武帝纪》称其"发委地，手过膝"', zh: '长发、双手过膝、宽厚、黑色冕服、冕旒', en: 'very long hair, arms reaching past the knees, generous calm face, black imperial robe and crown with bead tassels' },
  shaodi: { age: 14, role: ['boy emperor of Han, deposed by Dong Zhuo', '汉少帝（被董卓所废的少年天子）'], src: '189 年即位，数月后被董卓废为弘农王，次年被毒杀（《后汉书·皇后纪》）', zh: '少年天子、无须、稚气未脱、神情惶恐忧惧、冕旒、玄衣纁裳', en: 'young teenage emperor, beardless boyish face, frightened anxious expression, imperial crown with bead tassels, black and dark-red imperial robe' },
  hejin: { src: '《后汉书·何进传》"家本屠者"，以妹为皇后而贵', addZh: '屠户出身、身材粗壮', addEn: 'burly man of butcher-family origins raised to grand general' },
};

// —— 拼音名 ——
const EN_NAME: Record<string, string> = {
  lingdi: 'Emperor Ling of Han (Liu Hong)', shaodi: 'Liu Bian', zhurong: 'Lady Zhurong', dailai: 'Cave Lord Dailai', mulu: 'King Mulu', duosi: 'King Duosi', fengji: 'Pang Ji', gaixun: 'Gai Xun', zhangjiz: 'Zhang Ji', huanggai: 'Huang Gai', lijue: 'Li Jue', liushan: 'Liu Shan', zhangni: 'Zhang Ni', kebineng: 'Kebineng', gongdu: 'Gong Du', leibo: 'Lei Bo',
};
const ROLE: Record<string, [string, string]> = { luxun: ['commander-in-chief of Wu', '东吴大都督'], lvmeng: ['general of Wu', '东吴将领'], dengai: ['general of Wei', '曹魏将领'], zhonghui: ['general and strategist of Wei', '曹魏将领、谋士'] };
const ONE_WORD = new Set(['qiangqu', 'yufuluo', 'huchuquan', 'qubei', 'kebineng', 'helian', 'kuitou', 'budugen', 'suli', 'tadun', 'qiuliju', 'loupan', 'nanlou', 'supuyan', 'wuyan', 'wutugu', 'louban']);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const SUR2 = ['鲜于', '北宫'];
function enName(id: string, name: string) {
  if (EN_NAME[id]) return EN_NAME[id];
  const sy = pinyin(name, { surname: 'head', toneType: 'none', type: 'array' }) as string[];
  if (ONE_WORD.has(id)) return cap(sy.join(''));
  const sur = SUR2.find((x) => name.startsWith(x)) ?? surnameOf(name);
  const n = sur.length;
  return cap(sy.slice(0, n).join('')) + ' ' + cap(sy.slice(n).join(''));
}

const TRIBE_EN: Record<string, [string, string]> = { xiongnu: ['Southern Xiongnu chieftain', '南匈奴首领'], xianbei: ['Xianbei chieftain', '鲜卑首领'], wuhuan: ['Wuhuan chieftain', '乌桓首领'], nanman: ['chieftain of the southwestern Nanzhong tribes', '南中部族首领'], qiang: ['Qiang chieftain', '羌人首领'] };

const FRAME_EN = 'Half-length portrait, facing the viewer at a slight three-quarter angle, head in the upper third of the frame, vertical 5:7 composition.';
const STYLE_EN = 'Chinese woodblock print style with light ink-wash shading: bold black ink outlines, flat muted mineral colors (ochre, indigo, malachite green), aged xuan paper texture, a few cinnabar red accents, plain warm paper background.';
const NO_EN = 'No text, no calligraphy, no seal, no frame, no watermark.';
const FRAME_ZH = '半身像，正面微侧，头部位于画面上三分之一，竖构图 5:7。';
const STYLE_ZH = '中国木刻版画风格加淡墨晕染：粗黑墨线，低饱和矿物色平涂（赭石、靛青、石绿），旧宣纸纹理，少量朱砂红点缀，素净暖色纸底背景。';
const NO_ZH = '画面中不要文字、书法、印章、边框、水印。';
export const NEGATIVE = 'anime, manga, cartoon, chibi, 3D render, CGI, photorealistic photo, video game splash art, Japanese samurai armor, Ming or Qing dynasty costume, Manchu queue hairstyle, modern clothing, text, watermark, signature, frame, multiple people, extra fingers, deformed hands';

const seen = new Map<string, { sc: string; st: ReturnType<typeof newGame>; ch: ReturnType<typeof newGame>['chars'][number] }>();
for (const sc of ['200', '190', '184']) {
  const st = newGame({ player: sc === '184' ? 'liubei' : 'cao', scenario: sc, mode: 'expected' } as never);
  for (const ch of st.chars) if (!seen.has(ch.id)) seen.set(ch.id, { sc, st, ch });
}

const RULERS = new Set<string>();
for (const sc of ['200', '190', '184']) {
  const st = newGame({ player: sc === '184' ? 'liubei' : 'cao', scenario: sc, mode: 'expected' } as never);
  for (const F of Object.values(st.facs)) if (F.alive && !F.court) RULERS.add(F.ruler);
}

const rows: Record<string, string | number>[] = [];
for (const { sc, st, ch } of seen.values()) {
  const fd = FAMOUS_DESC[ch.id];
  const auto = Math.min(ch.dies - 2, Math.max(ch.born + 30, 200)) - ch.born;
  const age = fd?.age ?? Math.max(18, Math.min(60, auto));
  const s2 = { ...st, turn: turnOf(ch.born + age) };
  const L = lookOf(s2 as typeof st, { ...ch, status: 'active' as const });
  const d = describeLook(L);
  const F = st.facs[ch.fac];
  const tribe = TRIBE_OF(ch.id) ?? (/^(xiongnu|xianbei|wuhuan|nanman)/.test(ch.hint ?? '') ? (ch.hint ?? '').replace(/_.*/, '') : undefined);
  let role: [string, string];
  if (fd?.role) role = fd.role;
  else if (ROLE[ch.id]) role = ROLE[ch.id];
  else if (L.body === 'female' || L.hat === 'bun') role = ['noble lady', '贵族女子'];
  else if (tribe) role = TRIBE_EN[tribe] ?? ['tribal chieftain', '部族首领'];
  else if (L.hat === 'mian') role = ['emperor', '皇帝'];
  else if (L.extras.includes('eunuch')) role = ['palace eunuch', '宦官'];
  else if (L.body === 'dao') role = ['Taoist leader', '道首'];
  else if (L.hat === 'yellow') role = ['Yellow Turban rebel leader', '黄巾军首领'];
  else if (RULERS.has(ch.id)) role = ch.id === 'dongzhuo' ? ['warlord and chancellor of state', '军阀、汉相国'] : ['regional warlord', '割据群雄'];
  else if (L.body === 'armor' || (ch.war >= 13 && ch.war >= ch.wit) || ch.traits.includes('勇猛') || ch.traits.includes('骑将') || (ch.lead >= 14 && ch.lead > ch.wit)) role = ['general', '武将'];
  else role = ['scholar-official', '文臣'];
  const late = ch.born + age >= 220;
  const eraEn = tribe ? (late ? 'in the Three Kingdoms era' : 'in the late Eastern Han era') : late ? 'in Three Kingdoms-era China' : 'in late Eastern Han China';
  const eraZh = late ? '三国时期' : '东汉末年';
  const zhLook = (fd?.zh ?? d.zh + (fd?.addZh ? '、' + fd.addZh : '')).replace('貂蝉冠饰', '冠上饰貂尾与金蝉');
  const enLook = fd?.en ?? d.en + (fd?.addEn ? ', ' + fd.addEn : '');
  const nameEn = enName(ch.id, ch.name);
  const han = !tribe && role[0] !== 'woman warrior of the Nanzhong tribes' && !['wutugu', 'mulu'].includes(ch.id) ? ' Eastern Han dynasty attire.' : '';
  const en = `${nameEn} (${ch.name}), ${role[0]} ${eraEn}, about ${age} years old: ${enLook}.${han} ${FRAME_EN} ${STYLE_EN} ${NO_EN}`;
  const zh = `${ch.name}，${eraZh}${role[1]}，约 ${age} 岁。${zhLook}。${han ? '汉代服饰。' : ''}${FRAME_ZH}${STYLE_ZH}${NO_ZH}`;
  const yy = ch.yy ?? 0;
  rows.push({
    batch: yy >= 5 ? 1 : yy === 4 ? 2 : yy === 3 ? 3 : 4,
    yy, id: ch.id, name: ch.name, nameEn, born: ch.born, dies: ch.dies, age, role: role[1],
    fac: F ? `${sc} 年 ${F.name}` : `${sc} 年 在野`,
    src: fd?.src ?? (tribe ? '史书无外貌记载；按部族服饰和游戏内程序画像' : '史书无外貌记载；按游戏内程序画像，可自由调整'),
    look: zhLook, en, zh,
  });
}
rows.sort((a, b) => (b.yy as number) - (a.yy as number) || (a.born as number) - (b.born as number));
process.stdout.write(JSON.stringify({ negative: NEGATIVE, rows }, null, 1));
