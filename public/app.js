/* ==========================================================================
   Vidu API 调试台 · 前端逻辑
   ========================================================================== */
(() => {
  'use strict';

  /* ------------------------------ 常量与存储 ------------------------------ */
  const STORE = {
    configs: 'vidu.configs.v1',
    active: 'vidu.active.v1',
    theme: 'vidu.theme.v1',
    drafts: 'vidu.drafts.v1',
    history: 'vidu.history.v1',
    endpoint: 'vidu.endpoint.v1',
    autopoll: 'vidu.autopoll.v1',
    navCollapsed: 'vidu.nav.collapsed.v1',
  };
  const DEFAULT_BASE = 'https://api.vidu.cn';
  const POLL_INTERVAL = 5000;
  const POLL_MAX = 90;

  const ERROR_HINTS = {
    BadRequest: '请求不合法',
    FieldLacking: '缺少必填字段',
    FieldUnwanted: '传入了不支持的字段',
    FieldItemCountOutOfRange: '字段数量超出限制',
    PageSizeOutOfRange: '图片尺寸/比例不符合要求（<50M，比例需小于 1:4）',
    ImageDownloadFailure: '无法下载图片，请检查 URL 是否可公开访问',
    ImageFormatInvalid: '图片格式不支持（png/jpeg/jpg/webp）',
    OperationInProcess: '请求正在处理中，稍后重试',
    ImageCheckBodyJointsFailed: '输入图人体检测失败，请换一张图',
    ImageCheckFaceFailed: '输入图人脸检测失败，请换一张图',
    ImageObjectsUndetected: '输入图人体/人脸遮挡过多，请换一张图',
    TaskPromptPolicyViolation: '提示词触发内容安全审核',
    AuditSubmitIllegal: '输入未通过安全审核',
    CreditInsufficient: '积分不足',
    CreationPolicyViolation: '生成结果触发风控',
    ModelUnavailable: '模型不可用，请检查 model 取值',
    UserCancelled: '任务已被取消',
    FieldInvalid: '参数未通过合法性校验',
    Unauthorized: '鉴权失败，请检查 API Key',
    Forbidden: '没有权限访问该资源',
    TaskNotFound: '任务 ID 不存在',
    CreationNotFound: '生成物 ID 不存在',
    NotFound: '请求的资源不存在',
    Conflict: '资源主键冲突',
    Canceled: '请求被客户端取消',
    QuotaExceeded: '超出并发上限，请联系商务',
    TooManyRequests: '请求过于频繁，请降低轮询频率',
    SystemThrottling: '资源超限，请稍后重试',
    InternalServiceFailure: '服务端内部错误，请稍后重试',
  };

  /* ------------------------------ 模型清单 ------------------------------ */
  // 全部可选模型（按族分组展示），时长/分辨率为文档标注的可选范围
  const MODEL_SPECS = {
    'viduq4': { label: 'Vidu Q4 Preview', family: 'Vidu Q4', dur: '1-16 秒', res: '540p / 720p / 1080p' },
    'viduq3-pro': { label: 'Vidu Q3 Pro', family: 'Vidu Q3', dur: '1-16 秒', res: '540p / 720p / 1080p' },
    'viduq3-turbo': { label: 'Vidu Q3 Turbo', family: 'Vidu Q3', dur: '1-16 秒', res: '540p / 720p / 1080p' },
    'viduq2': { label: 'Vidu Q2', family: 'Vidu Q2', dur: '1-10 秒', res: '540p / 720p / 1080p' },
    'viduq2-pro': { label: 'Vidu Q2 Pro', family: 'Vidu Q2', dur: '1-10 秒', res: '540p / 720p / 1080p' },
    'viduq2-turbo': { label: 'Vidu Q2 Turbo', family: 'Vidu Q2', dur: '1-10 秒', res: '540p / 720p / 1080p' },
    'viduq2-pro-fast': { label: 'Vidu Q2 Pro Fast', family: 'Vidu Q2', dur: '1-10 秒', res: '720p / 1080p' },
    'viduq1': { label: 'Vidu Q1', family: 'Vidu Q1', dur: '5 秒', res: '1080p' },
    'viduq1-classic': { label: 'Vidu Q1 Classic', family: 'Vidu Q1', dur: '5 秒', res: '1080p' },
    'vidu2.0': { label: 'Vidu 2.0', family: 'Vidu 2.x', dur: '4 / 8 秒', res: '360p / 720p / 1080p' },
    'vidu1.5': { label: 'Vidu 1.5', family: 'Vidu 2.x', dur: '4 / 8 秒', res: '360p / 720p / 1080p' },
    'audio1.0': { label: 'Vidu Audio 1.0', family: 'Vidu Audio', dur: '2-10 秒', res: '音频' },
    'vidu-s2': { label: 'Vidu S2 Avatar', family: 'Vidu S', dur: '跟随素材', res: '540p / 720p' },
    'vidu-s1': { label: 'Vidu S1 Avatar', family: 'Vidu S', dur: '跟随素材', res: '540p / 720p' },
    'vidu-s2-editing': { label: 'Vidu S2 Editing', family: 'Vidu S', dur: '跟随源视频', res: '540p' },
    'vidu-s3-avatar': { label: 'Vidu S3 Avatar（内测）', family: 'Vidu S3', dur: '跟随素材', res: '内测，待官方文档' },
    'vidu-s3-editing': { label: 'Vidu S3 Editing（内测）', family: 'Vidu S3', dur: '跟随源视频', res: '内测，待官方文档' },
  };

  /* ------------------------------ 接口定义 ------------------------------ */
  const MODELS_T2V = ['viduq4', 'viduq3-pro', 'viduq3-turbo', 'viduq2', 'viduq2-pro', 'viduq2-turbo', 'viduq1', 'vidu1.5'];
  const MODELS_I2V = ['viduq4', 'viduq3-pro', 'viduq3-turbo', 'viduq2-pro', 'viduq2-pro-fast', 'viduq2-turbo', 'viduq2', 'viduq1', 'viduq1-classic', 'vidu2.0', 'vidu1.5'];
  const MODELS_REF = ['viduq4', 'viduq3-pro', 'viduq3-turbo', 'viduq2', 'viduq1', 'vidu2.0', 'vidu1.5'];

  // 数字人（非实时）音色：取自官方音色列表 · Avatar Non-realtime · 中文普通话
  const AVATAR_VOICES = [
    { value: 'female-shaonv', label: '少女音色（女）' },
    { value: 'female-yujie', label: '御姐音色（女）' },
    { value: 'female-chengshu', label: '成熟女性音色（女）' },
    { value: 'female-tianmei', label: '甜美女性音色（女）' },
    { value: 'male-qn-qingse', label: '青涩青年音色（男）' },
    { value: 'male-qn-jingying', label: '精英青年音色（男）' },
    { value: 'male-qn-badao', label: '霸道青年音色（男）' },
    { value: 'male-qn-daxuesheng', label: '青年大学生音色（男）' },
    { value: 'female-shaonv-jingpin', label: '少女音色 beta（女）' },
    { value: 'female-yujie-jingpin', label: '御姐音色 beta（女）' },
    { value: 'male-qn-jingying-jingpin', label: '精英青年音色 beta（男）' },
    { value: 'clever_boy', label: '聪明男童' },
    { value: 'cute_boy', label: '可爱男童' },
    { value: 'lovely_girl', label: '萌萌女童' },
    { value: 'cartoon_pig', label: '卡通猪小琪（角色）' },
    { value: 'Robot_Armor', label: '机甲（角色）' },
    { value: 'Chinese_News_Anchor', label: '新闻女声（女）' },
    { value: 'Chinese_Male_Announcer', label: '播音男声（男）' },
    { value: 'Chinese_Reliable_Executive', label: '沉稳高管（男）' },
    { value: 'Chinese_Wise_Women', label: '知性姐姐（女）' },
    { value: 'Chinese_Warm_Bestie', label: '暖心闺蜜（女）' },
    { value: 'Chinese_Gentleman', label: '温和男声（男）' },
    { value: 'Chinese_Humorous_Elder', label: '幽默老人（男）' },
    { value: 'Chinese_Kind-hearted_Elder', label: '六十多岁的奶奶（女）' },
    { value: 'Chinese_HK_Flight_Attendant', label: '空姐（港式普通话）' },
    { value: 'junlang_nanyou', label: '俊朗男友（男）' },
    { value: 'tianxin_xiaoling', label: '甜心小玲（女）' },
    { value: 'qiaopi_mengmei', label: '俏皮萌妹（女）' },
  ];

  const FIELD = {
    model: (options, def, hint) => ({
      k: 'model', label: '模型', type: 'model', req: true, def, options, hint,
    }),
    prompt: (hint, req) => {
      const m = /最长\s*(\d+)\s*字符/.exec(hint || '');
      return {
        k: 'prompt', label: '提示词', type: 'textarea', req: req !== false, full: true, rows: 3,
        counter: m ? Number(m[1]) : 2000,
        placeholder: '输入详细的描述…', hint: hint || '留空则不传该字段',
      };
    },
    duration: (hint) => ({ k: 'duration', label: '时长（秒）', type: 'number', min: 1, max: 16, hint }),
    seed: () => ({ k: 'seed', label: '随机种子', type: 'number', hint: '0 或不传 = 随机', adv: true }),
    resolution: (options, def) => ({ k: 'resolution', label: '分辨率', type: 'pills', options, def }),
    aspect: (options, def, hint) => ({ k: 'aspect_ratio', label: '画面比例', type: 'pills', options: options || ['16:9', '9:16', '4:3', '3:4', '1:1'], def: def || '16:9', hint }),
    movement: (hint) => ({ k: 'movement_amplitude', label: '运动幅度', type: 'select', options: ['auto', 'small', 'medium', 'large'], hint, adv: true }),
    bgm: () => ({ k: 'bgm', label: '背景音乐', type: 'bool', hint: '自动挑选预设 BGM', adv: true }),
    offpeak: () => ({ k: 'off_peak', label: '错峰模式', type: 'bool', hint: '积分更省，48 小时内出片', adv: true }),
    watermark: () => ({ k: 'watermark', label: '添加水印', type: 'bool', hint: '默认不加', adv: true }),
    wmPosition: () => ({
      k: 'wm_position', label: '水印位置', type: 'pills', options: ['1', '2', '3', '4'], adv: true,
      hint: '1 左上 / 2 右上 / 3 右下 / 4 左下', showIf: (d) => String(d.watermark) === 'true',
    }),
    wmUrl: () => ({
      k: 'wm_url', label: '水印图片 URL', type: 'text', full: true, placeholder: 'https://…（不传则用默认水印）', adv: true,
      showIf: (d) => String(d.watermark) === 'true',
    }),
    meta: () => ({ k: 'meta_data', label: '元数据（JSON 字符串）', type: 'jsonstr', rows: 3, full: true, placeholder: '{"Label":"your_label","ContentProducer":"…"}', hint: '按字符串提交，编码后 ≤1MB；留空则用 Vidu 默认标识', adv: true }),
    callback: () => ({ k: 'callback_url', label: '回调地址', type: 'text', full: true, placeholder: 'https://your-domain.com/callback', adv: true }),
    payload: () => ({ k: 'payload', label: '透传参数', type: 'text', placeholder: '原样返回，便于对账', adv: true }),
    /* 数字人专用 */
    jsonstr: (k, label, hint, placeholder) => ({
      k, label, type: 'jsonstr', full: true, rows: 3, adv: true, hint, placeholder,
    }),
    avatarMode: () => ({
      k: '__mode', label: '驱动方式', type: 'pills', uiOnly: true, def: 'audio',
      options: [{ value: 'audio', label: '音频驱动' }, { value: 'text', label: '文本驱动' }],
      hint: '音频驱动按音频实际时长出片；文本驱动由系统合成语音后驱动',
    }),
    avatarAudio: () => ({
      k: 'audio', label: '驱动音频', type: 'audio', req: true, full: true,
      hint: '支持 mp3 / wav / m4a 公网 URL，或选本地文件转 Base64；与文本同时存在时以音频为准',
      showIf: (d) => String(d.__mode || 'audio') !== 'text',
    }),
    avatarText: () => ({
      k: 'text', label: '说话文本', type: 'textarea', req: true, full: true, rows: 4, counter: 10000,
      placeholder: '输入角色要说的内容，系统会合成语音并驱动口型',
      hint: '最长 10000 字符；文本模式按合成语音时长计费',
      showIf: (d) => String(d.__mode) === 'text',
    }),
    avatarVoice: () => ({
      k: 'voice', label: '音色', type: 'select', adv: true,
      options: AVATAR_VOICES,
      hint: '仅文本模式生效；不传则由系统挑默认音色，其他语种见官方音色列表',
      showIf: (d) => String(d.__mode) === 'text',
    }),
    avatarWm: () => ({
      k: 'watermark', label: '添加水印', type: 'bool', adv: true,
      hint: '与视频接口相反：数字人默认开启，只有显式传 false 才关闭',
    }),
    avatarWmPos: () => ({
      k: 'wm_position', label: 'AI 标识位置', type: 'pills', adv: true,
      options: [
        { value: 'top_left', label: '左上' }, { value: 'top_right', label: '右上' },
        { value: 'bottom_left', label: '左下' }, { value: 'bottom_right', label: '右下' },
      ],
      hint: '仅 watermark=true 时生效；Vidu 品牌水印固定右下角',
      showIf: (d) => String(d.watermark) === 'true',
    }),
  };

  /* 高级：临时覆盖请求路径，用来试内测 / 未公开接口，不用改代码 */
  const PATH_FIELD = {
    k: '__path', label: '请求路径覆盖', type: 'text', full: true, adv: true,
    placeholder: '留空走官方路径，例如 /ent/s3_editing/offline',
    hint: '只在试内测接口时用；填完整路径（以 / 开头），会替换上面的默认路径',
  };

  /* 实时接口的鉴权写法：S3 文档里 Avatar 写「Token vda_xxx」，Editing 写「vda_xxx」不带前缀，留个开关免得卡在 401 */
  const AUTH_FIELD = {
    k: '__auth', label: 'Authorization 写法', type: 'pills', uiOnly: true, advOnly: true, adv: true, def: '',
    options: [
      { value: '', label: '默认（Token）' },
      { value: 'raw', label: '裸 Key' },
      { value: 'bearer', label: 'Bearer' },
    ],
    hint: '官方 Editing 文档写的是 Authorization: vda_xxx（不加 Token）；默认按 Token 发送，若返回 401/403 切到「裸 Key」再试',
  };

  const VOICE_LANGS = [
    { value: 'zh', label: '中文 zh' }, { value: 'en', label: '英语 en' },
    { value: 'ja', label: '日语 ja' }, { value: 'ko', label: '韩语 ko' },
    { value: 'es', label: '西语 es' }, { value: 'pt', label: '葡语 pt' },
    { value: 'fr', label: '法语 fr' }, { value: 'de', label: '德语 de' },
    { value: 'ru', label: '俄语 ru' }, { value: 'it', label: '意语 it' },
    { value: 'th', label: '泰语 th' }, { value: 'vi', label: '越南语 vi' },
    { value: 'id', label: '印尼语 id' }, { value: 'ar', label: '阿拉伯语 ar' },
    { value: 'tr', label: '土耳其语 tr' }, { value: 'hi', label: '印地语 hi' },
    { value: 'nl', label: '荷兰语 nl' }, { value: 'pl', label: '波兰语 pl' },
    { value: 'sv', label: '瑞典语 sv' }, { value: 'ms', label: '马来语 ms' },
    { value: 'Dongbei', label: '东北话' }, { value: 'Sichuan', label: '四川话' },
    { value: 'Shannxi', label: '陕西话' }, { value: 'Henan', label: '河南话' },
    { value: 'Tianjin', label: '天津话' }, { value: 'Changsha', label: '长沙话' },
    { value: 'Hangzhou', label: '杭州话' },
  ];

  const ENDPOINTS = [
    {
      id: 'text2video', group: '视频生成', name: '文生视频', method: 'POST', path: '/ent/v2/text2video',
      desc: '输入一段文本提示词生成视频，支持 Q 系列模型与音视频直出。',
      fields: [
        FIELD.model(MODELS_T2V, 'viduq2', '按族选择：Q4 / Q3 / Q2 / Q1 / 2.x'),
        { k: 'style', label: '风格', type: 'select', options: ['general', 'anime'], hint: 'q2 起该参数不生效', adv: true },
        FIELD.prompt('最长 1500 字符'),
        FIELD.duration('随模型而定，见模型说明'),
        FIELD.resolution(['540p', '720p', '1080p'], '720p'),
        FIELD.aspect(),
        FIELD.seed(),
        FIELD.movement(),
        FIELD.bgm(),
        FIELD.offpeak(),
        FIELD.watermark(),
        FIELD.wmPosition(),
        FIELD.wmUrl(),
        FIELD.meta(),
        FIELD.callback(),
        FIELD.payload(),
      ],
      sample: { model: 'viduq2', prompt: '一只橘猫蹲在窗台上，阳光穿过玻璃，镜头缓慢推近，毛发细节清晰。', duration: 5, resolution: '720p' },
    },
    {
      id: 'img2video', group: '视频生成', name: '图生视频', method: 'POST', path: '/ent/v2/img2video',
      desc: '以一张图片为首帧生成视频，支持镜头运动与音频直出。',
      fields: [
        FIELD.model(MODELS_I2V, 'viduq2-turbo', 'pro 效果更好，turbo 更快，pro-fast 最便宜'),
        { k: 'images', label: '首帧图片', type: 'images', req: true, max: 1, full: true, hint: '图片 URL 或 Base64（≤10MB），支持 png/jpg/webp' },
        FIELD.prompt('最长 1500 字符'),
        FIELD.duration('q2 1-10；q1 固定 5；2.x 为 4/8'),
        FIELD.resolution(['360p', '540p', '720p', '1080p'], '720p'),
        FIELD.movement(),
        FIELD.seed(),
        { k: 'audio', label: '音视频直出', type: 'bool', hint: '开启后 voice_id 才生效，且不支持错峰' },
        { k: 'voice_id', label: '音色 ID', type: 'text', placeholder: '留空由系统推荐', adv: true, showIf: (d) => String(d.audio) === 'true' },
        { k: 'is_rec', label: '推荐提示词', type: 'bool', hint: '额外消耗 10 积分', adv: true },
        FIELD.bgm(),
        FIELD.offpeak(),
        FIELD.watermark(),
        FIELD.wmPosition(),
        FIELD.wmUrl(),
        FIELD.meta(),
        FIELD.callback(),
        FIELD.payload(),
      ],
      sample: { model: 'viduq2-turbo', prompt: '镜头缓慢推近，人物微笑并轻轻转头。' },
    },
    {
      id: 'reference2video', group: '视频生成', name: '参考生视频', method: 'POST', path: '/ent/v2/reference2video',
      desc: '上传 1-7 张参考图，保持主体一致性生成视频。',
      fields: [
        FIELD.model(MODELS_REF, 'viduq2', 'q 系列最多 7 张参考图；2.x 最多 3 张'),
        { k: 'images', label: '参考图片', type: 'images', req: true, max: 7, full: true, hint: '1-7 张，主体越清晰一致性越好' },
        FIELD.prompt('描述主体动作与场景'),
        FIELD.duration('q2：1-10；q3：1-16；q1：5；2.0：4'),
        FIELD.aspect(['16:9', '9:16', '4:3', '3:4', '1:1'], '16:9', '4:3 / 3:4 仅 q 系列支持'),
        FIELD.resolution(['360p', '540p', '720p', '1080p'], '720p'),
        FIELD.movement(),
        FIELD.seed(),
        FIELD.bgm(),
        FIELD.offpeak(),
        FIELD.watermark(),
        FIELD.wmPosition(),
        FIELD.wmUrl(),
        FIELD.meta(),
        FIELD.callback(),
        FIELD.payload(),
      ],
      sample: { model: 'viduq2', prompt: '画面中的两个主体相视而笑，镜头环绕半圈。' },
    },
    {
      id: 'start-end2video', group: '视频生成', name: '首尾帧', method: 'POST', path: '/ent/v2/start-end2video',
      desc: '给定首帧与尾帧图片，生成两者之间的过渡视频。',
      fields: [
        FIELD.model(MODELS_I2V, 'viduq2-turbo', '首尾帧建议使用同一模型族的参数'),
        { k: 'images', label: '首帧 + 尾帧', type: 'images', req: true, max: 2, full: true, hint: '第 1 张为首帧、第 2 张为尾帧，分辨率需相近（比例 0.8~1.25）' },
        FIELD.prompt('描述过渡过程中的动作'),
        FIELD.duration('q2 系列 1-8 秒'),
        FIELD.resolution(['360p', '540p', '720p', '1080p'], '720p'),
        FIELD.movement(),
        FIELD.seed(),
        { k: 'is_rec', label: '推荐提示词', type: 'bool', hint: '额外消耗 10 积分' },
        FIELD.bgm(),
        FIELD.offpeak(),
        FIELD.watermark(),
        FIELD.wmPosition(),
        FIELD.wmUrl(),
        FIELD.meta(),
        FIELD.callback(),
        FIELD.payload(),
      ],
      sample: { model: 'viduq2-turbo', prompt: '镜头拉近，鸟振翅向右飞出画面。' },
    },
    {
      id: 'template2video', group: '视频生成', name: '场景模板', method: 'POST', path: '/ent/v2/template2video',
      desc: '使用预设玩法模板（如拥抱、亲吻、与兽同行）快速出片。',
      fields: [
        { k: 'template', label: '模板', type: 'combo', req: true, full: true, options: ['hugging', 'kissing', 'beast_companion', 'exotic_princess', 'subject_3', 'pubg_winner_hit'], placeholder: '模板枚举值，见场景示例中心', hint: '不同模板支持的参数不同' },
        { k: 'images', label: '图片', type: 'images', req: true, max: 3, full: true },
        FIELD.prompt('subject_3 / pubg_winner_hit 可留空', false),
        { k: 'aspect_ratio', label: '画面比例', type: 'pills', options: ['16:9', '9:16'], def: '16:9' },
        { k: 'area', label: '地域（异域公主）', type: 'select', options: ['auto', 'denmark', 'uk', 'africa', 'china', 'mexico', 'switzerland', 'russia', 'italy', 'korea', 'thailand', 'india', 'japan'], adv: true, showIf: (d) => d.template === 'exotic_princess' },
        { k: 'beast', label: '动物（与兽同行）', type: 'select', options: ['auto', 'bear', 'tiger', 'elk', 'snake', 'lion', 'wolf'], adv: true, showIf: (d) => d.template === 'beast_companion' },
        FIELD.seed(),
        FIELD.bgm(),
        FIELD.watermark(),
        FIELD.wmPosition(),
        FIELD.wmUrl(),
        FIELD.meta(),
        FIELD.callback(),
        FIELD.payload(),
      ],
      sample: { template: 'hugging', prompt: '画面中的两个主体转向彼此，并开始拥抱。' },
    },
    {
      id: 'template-story', group: '视频生成', name: '模板成片', method: 'POST', path: '/ent/v2/template-story',
      desc: '按故事模板把多张图片剪辑成短片。',
      fields: [
        { k: 'story', label: '故事模板', type: 'pills', req: true, options: ['love_story', 'workday_feels'], def: 'love_story' },
        { k: 'images', label: '图片', type: 'images', req: true, max: 4, full: true, hint: '建议 3-4 张，按叙事顺序上传' },
        FIELD.payload(),
        FIELD.callback(),
      ],
      sample: { story: 'love_story' },
    },
    {
      id: 'upscale-new', group: '视频生成', name: '智能超清', method: 'POST', path: '/ent/v2/upscale-new',
      desc: '对已有视频做超分辨率增强，支持 1080p / 2K / 4K / 8K。',
      fields: [
        { k: 'video_url', label: '视频 URL', type: 'text', full: true, placeholder: 'https://…（mp4/mov/mkv 等，≤300 秒）' },
        { k: 'video_creation_id', label: '生成物 ID', type: 'text', full: true, placeholder: '使用 Vidu 生成视频的 creation id，优先级高于 URL', hint: '两个至少传一个' },
        { k: 'upscale_resolution', label: '目标分辨率', type: 'pills', options: ['1080p', '2K', '4K', '8K'], def: '1080p', hint: '必须高于原视频' },
        FIELD.payload(),
        FIELD.callback(),
      ],
      sample: { upscale_resolution: '1080p' },
    },
    {
      id: 's-avatar', group: '数字人', name: '数字人 · S2', method: 'POST', path: '/ent/s_avatar/offline',
      desc: '一张角色图 + 一段音频（或说话文本），异步生成口型与动作对齐的说话视频。实测 40 秒～2 分钟。',
      fields: [
        FIELD.avatarMode(),
        { ...FIELD.model(['vidu-s2', 'vidu-s3-avatar', 'vidu-s1'], 'vidu-s2',
          'S2 动作与口型更自然；S1 更稳，不支持复杂动作；S3 内测中，模型 ID 待官方确认，需账号白名单，未开通会返回「模型未登记」'), lead: true },
        { k: 'image', label: '角色图', type: 'images', req: true, max: 1, full: true, single: true,
          hint: '单人正脸清晰图，PNG / JPG / WEBP，≤50MB；全身、半身均可' },
        FIELD.avatarAudio(),
        FIELD.avatarText(),
        FIELD.avatarVoice(),
        { k: 'resolution', label: '分辨率', type: 'pills', options: ['540p', '720p'], def: '540p' },
        FIELD.jsonstr('timeline', '动作时间轴',
          'JSON 对象，自动序列化成字符串提交；不填则由系统按音频自动编排动作',
          '{"actions":[{"text":"比个心","time_range":[2,10]}]}'),
        FIELD.avatarWm(),
        FIELD.avatarWmPos(),
        { k: 'wm_url', label: '自定义水印图 URL', type: 'text', full: true, adv: true,
          placeholder: 'https://…（不传则用默认水印）', showIf: (d) => String(d.watermark) === 'true' },
        FIELD.jsonstr('meta_data', '元数据（JSON 字符串）', '原样回传，便于对账', '{"Label":"your_label"}'),
        FIELD.callback(),
        FIELD.payload(),
      ],
      sample: {},
    },
    {
      id: 's-editing', group: '视频编辑', name: '视频编辑 · S2', method: 'POST', path: '/ent/s_editing/offline',
      desc: '给一段源视频 + 按时间排列的场景切换，异步生成换风格 / 换装 / 换主体 / 换背景后的成片。S3 内测的编辑能力沿用同一套动作结构。',
      fields: [
        { ...FIELD.model(['vidu-s2-editing', 'vidu-s3-editing'], 'vidu-s2-editing',
          '缺省 vidu-s2-editing；S3 内测中，模型 ID 待官方确认，需账号白名单，未开通会返回「模型未登记」'), lead: true },
        { k: 'video', label: '源视频', type: 'text', req: true, full: true,
          placeholder: 'https://…/source.mp4 或 ssupload id',
          hint: 'MP4 / H.264，短边 540p、24fps，≤1 GiB、≤30 分钟；不支持 base64' },
        {
          k: 'actions', label: '场景切换（JSON 数组）', type: 'json', req: true, full: true, rows: 9,
          placeholder: '[\n  { "time_s": 0, "image_uri": "https://…/style.jpg", "editing_type": "style_transfer" }\n]',
          def: '[\n  { "time_s": 0, "image_uri": "https://example.com/style.jpg", "editing_type": "style_transfer" }\n]',
          hint: '1-32 条；首条 time_s 必须为 0，之后严格递增。editing_type：style_transfer 换风格 / virtual_tryon 试衣 / subject_replacement 换主体 / background_replacement 换背景',
        },
        { k: 'resolution', label: '输出分辨率', type: 'pills', options: ['540p', '720p', '1080p', '2K'], def: '540p',
          hint: '文档标默认 540p，响应里回显也是 540p，先按 540p 测' },
        { k: 'watermark', label: '添加水印', type: 'bool', def: true, adv: true,
          hint: '与视频接口相反：编辑默认开启，要关需显式传 false' },
        FIELD.avatarWmPos(),
        { k: 'wm_url', label: '自定义水印图 URL', type: 'text', full: true, adv: true,
          placeholder: 'https://…（不传则用默认水印）', showIf: (d) => String(d.watermark) === 'true' },
        FIELD.jsonstr('meta_data', '元数据（JSON 字符串）', '原样回传，便于对账', '{"Label":"your_label"}'),
        FIELD.callback(),
        FIELD.payload(),
      ],
      sample: {},
    },
    {
      id: 'lip-sync', group: '视频生成', name: '对口型', method: 'POST', path: '/ent/v2/lip-sync',
      desc: '让视频中的人物按音频或文本说话，自动对齐口型。',
      fields: [
        { k: 'video_url', label: '原视频 URL', type: 'text', req: true, full: true, placeholder: 'https://…（mp4/mov/avi，1-600 秒）' },
        { k: 'audio_url', label: '音频 URL', type: 'text', full: true, placeholder: 'https://…（wav/mp3/m4a，≤100MB）', hint: '与文本二选一，同时存在时以音频为准' },
        { k: 'text', label: '口播文本', type: 'textarea', full: true, rows: 3, placeholder: '4-2000 字符' },
        { k: 'character_id', label: '音色 ID', type: 'text', placeholder: '如 male_1', hint: '仅文本驱动时生效', adv: true },
        { k: 'language', label: '语种', type: 'text', placeholder: '如 zh / en', adv: true },
        { k: 'speed', label: '语速', type: 'number', min: 0.5, max: 1.5, step: 0.1, hint: '0.5-1.5，默认 1.0', adv: true },
        { k: 'volume', label: '音量', type: 'number', min: 0, max: 10, hint: '0 为正常音量', adv: true },
        FIELD.callback(),
      ],
      sample: { text: '你好，欢迎使用 Vidu 开放平台。' },
    },
    {
      id: 'text2audio', group: '音频生成', name: '文生音频', method: 'POST', path: '/ent/v2/text2audio',
      desc: '根据文本描述生成 2-10 秒音效或环境声。',
      fields: [
        { k: 'model', label: '模型', type: 'model', req: true, options: ['audio1.0'], def: 'audio1.0' },
        FIELD.prompt('描述音效，最长 1500 字符'),
        { k: 'duration', label: '时长（秒）', type: 'number', min: 2, max: 10, def: 10 },
        FIELD.seed(),
        FIELD.callback(),
      ],
      sample: { model: 'audio1.0', prompt: '清晨的鸟叫声，远处有轻微的风声。', duration: 10 },
    },
    {
      id: 'timing2audio', group: '音频生成', name: '可控文生音效', method: 'POST', path: '/ent/v2/timing2audio',
      desc: '按时间轴描述多个音效事件，支持事件重叠。',
      fields: [
        { k: 'model', label: '模型', type: 'model', req: true, options: ['audio1.0'], def: 'audio1.0' },
        {
          k: 'timing_prompts', label: '时间轴事件（JSON 数组）', type: 'json', req: true, full: true, rows: 8,
          placeholder: '[\n  { "from": 0, "to": 3, "prompt": "清晨的鸟叫声" },\n  { "from": 3, "to": 6, "prompt": "火车驶过" }\n]',
          def: '[\n  { "from": 0, "to": 3, "prompt": "清晨的鸟叫声" },\n  { "from": 3, "to": 6, "prompt": "远处火车驶过" }\n]',
          hint: 'from / to 需在 0~duration 内',
        },
        { k: 'duration', label: '时长（秒）', type: 'number', min: 2, max: 10, def: 10 },
        FIELD.seed(),
        FIELD.callback(),
      ],
      sample: { model: 'audio1.0', duration: 10 },
    },
    {
      id: 'prompt-recommendation', group: '辅助工具', name: '推荐提示词', method: 'POST', path: '/ent/v2/img2video-prompt-recommendation',
      desc: '上传一张图片，返回可直接使用的图生视频/模板提示词。',
      fields: [
        { k: 'images', label: '输入图片', type: 'images', req: true, max: 1, full: true },
        { k: 'type', label: '推荐类型', type: 'chips', req: true, full: true, options: ['img2video', 'template'], def: ['img2video'] },
        { k: 'count', label: '返回条数', type: 'number', min: 1, max: 10, def: 5, hint: '两种类型各返回 count 条' },
        { k: 'resolution', label: '目标分辨率', type: 'select', options: ['360p', '720p'], def: '360p' },
      ],
      sample: { type: ['img2video', 'template'], count: 5 },
    },
    {
      id: 'reference2image', group: '图片生成', name: '参考生图', method: 'POST', path: '/ent/v2/reference2image',
      desc: '以 1-7 张参考图生成主体一致的图片。',
      fields: [
        FIELD.model(['viduq1'], 'viduq1', '当前仅 viduq1 支持参考生图'),
        { k: 'images', label: '参考图片', type: 'images', req: true, max: 7, full: true },
        FIELD.prompt('最长 2000 字符'),
        FIELD.aspect(['16:9', '9:16', '1:1'], '16:9'),
        FIELD.seed(),
        FIELD.payload(),
        FIELD.callback(),
      ],
      sample: { model: 'viduq1', prompt: '同一位角色站在赛博朋克街头，雨夜霓虹。' },
    },
    {
      id: 'task-detail', group: '任务与账户', name: '查询任务', method: 'GET', path: '/ent/v2/tasks/{id}/creations',
      desc: '轮询任务状态并获取生成结果；生成物 URL 有效期以文档为准（主站标注 1 小时）。',
      pathParams: [{ k: 'id', label: '任务 ID', req: true, placeholder: '创建任务返回的 task_id' }],
      fields: [],
    },
    {
      id: 'task-cancel', group: '任务与账户', name: '取消任务', method: 'POST', path: '/ent/v2/tasks/{id}/cancel',
      desc: '取消排队中或处理中的任务（错峰任务也可取消）。',
      pathParams: [{ k: 'id', label: '任务 ID', req: true }],
      fields: [],
    },
    {
      id: 'credits', group: '任务与账户', name: '查询积分', method: 'GET', path: '/ent/v2/credits',
      desc: '查看剩余积分、并发上限与资源包详情。只有余额，没有消费流水；单笔消耗看「查询任务」的 credits 字段。',
      fields: [{ k: 'show_detail', label: '展示资源包详情', type: 'bool', req: true, in: 'query', def: true }],
    },
    {
      id: 'avatar-asset-create', group: '数字人资产', name: '创建人设', method: 'POST', path: '/live/v1/avatars',
      desc: '上传形象图生成可复用的数字人资产，实时/组件版可直接引用它的 id，省去每次传图。',
      fields: [
        { k: 'image_uri', label: '形象图', type: 'images', req: true, max: 1, full: true, single: true,
          hint: '单人全身或半身图；PNG/JPG/WEBP，≤50MB，base64 decode 后需 <20MB' },
        { k: 'name', label: '展示名', type: 'text', placeholder: '可留空', hint: '仅用于自己区分' },
      ],
      sample: { name: '我的形象' },
    },
    {
      id: 'avatar-asset-list', group: '数字人资产', name: '人设列表', method: 'GET', path: '/live/v1/avatars',
      desc: '分页列出已创建的形象资产。资产 90 天后自动删除。',
      fields: [
        { k: 'pager.page', label: '页码', type: 'number', min: 0, in: 'query', placeholder: '从 0 开始，默认 0' },
        { k: 'pager.pagesz', label: '每页数量', type: 'number', min: 1, max: 100, in: 'query', placeholder: '默认 10，最大 100' },
      ],
    },
    {
      id: 'avatar-asset-get', group: '数字人资产', name: '查询人设', method: 'GET', path: '/live/v1/avatars/{id}',
      desc: '查询单个形象资产及生成状态（created / processing / success / failed）。',
      pathParams: [{ k: 'id', label: '形象资产 ID', req: true }],
      fields: [],
    },
    {
      id: 'avatar-asset-del', group: '数字人资产', name: '删除人设', method: 'DELETE', path: '/live/v1/avatars/{id}',
      desc: '删除不再需要的形象资产。',
      pathParams: [{ k: 'id', label: '形象资产 ID', req: true }],
      fields: [],
    },
    /* 人设管理聚合页：把上面 4 个 /live/v1/avatars 接口收进一个页面，侧栏只留一个入口 */
    {
      id: 'avatar-manager', group: '人设管理', name: '人设管理', method: 'GET', path: '/live/v1/avatars', virtual: true,
      desc: '在一个页面里管理数字人形象资产：列出 / 创建 / 查询 / 删除，底层仍调用 /live/v1/avatars 的四个接口。资产 90 天后自动删除，status=success 才能用于实时会话。',
      fields: [],
    },

    /* ---------------------------------- S3 实时数字人 ---------------------------------- */
    {
      id: 's3-live-create', group: 'S3 实时', name: '实时会话 · 标准版', method: 'POST', path: '/live/s_avatar/realtime',
      desc: 'S3 标准版实时数字人：服务端建会话，拿到 live.id / client_secret / rtc 后，浏览器再建 WS 与 RTC。创建成功只代表房间建好，WS 初始化与 RTC 入会要分开验证。',
      fields: [
        { k: 'model', label: '模型', type: 'pills', req: true, def: 'vidu-s3', options: ['vidu-s3', 'vidu-s2', 'vidu-s1'], lead: true },
        {
          k: 'call_mode', label: '交互方式', type: 'pills', def: 'video', lead: true,
          options: [{ value: 'video', label: '音视频' }, { value: 'audio', label: '纯语音' }],
        },
        { k: 'resolution', label: '分辨率', type: 'select', def: '720p', options: ['540p', '720p', '1080p', '2k'], lead: true },
        { k: '__avatar_pick', label: '从人设列表选择', type: 'avatarPick', uiOnly: true, full: true,
          hint: '点「加载」拉取账号已有形象，选中后自动填入下面的形象 ID；也可直接手填 ID 或上传图片' },
        { k: 'avatar.id', label: '形象资产 ID', type: 'text', placeholder: '已有形象填 id，如 68a1f…', hint: '与「形象图片」二选一，别同时填' },
        {
          k: 'avatar.image_uri', label: '形象图片', type: 'images', single: true, max: 1, full: true,
          hint: '公网 URL 或 base64，单人图；≤50MB，base64 需带 data:image/… 前缀',
        },
        {
          k: 'avatar.persona', label: '人设', type: 'textarea', req: true, full: true, rows: 4, counter: 50000,
          placeholder: '你是一名友好的客服，请自然、简洁地回答用户问题',
          hint: '必填，5 万字以内；外貌/背景/动作只是描述，不会触发真实动作或检索',
        },
        { k: 'avatar.voice', label: '音色', type: 'text', def: 'Tina', hint: '默认 Tina；必须与 voice_model.provider 对应，不一致返回 400' },
        {
          k: 'voice_model.provider', label: '实时语音模型', type: 'pills', def: 'qwen_omni', adv: true,
          options: [{ value: 'qwen_omni', label: 'qwen_omni' }, { value: 'doubao', label: 'doubao' }],
          hint: '创建后不可更换；doubao 不支持用户视频画面输入，国内站还忽略 vad / llm',
        },
        { k: 'avatar.greeting_disabled', label: '禁用开场白', type: 'bool', adv: true, hint: '默认 false，即自动开场' },
        { k: 'avatar.greeting_instruction', label: '开场白提示词', type: 'text', adv: true, placeholder: '≤200 字符' },
        { k: 'avatar.farewell_enabled', label: '结束语视频', type: 'bool', adv: true, hint: '结束时多播几秒礼貌离开画面' },
        { k: 'avatar.persona_enhance', label: '人设增强', type: 'bool', adv: true, hint: 'true 会先扩写优化人设' },
        { k: 'enable_recording', label: '录播回显', type: 'bool', adv: true, hint: '结束约 2 分钟后可用「录播查询」拿 MP4，地址 24 小时有效' },
        { k: 'idle_timeout_seconds', label: '无输入断开（秒）', type: 'number', min: 10, max: 7200, adv: true, placeholder: '默认 7200' },
        { k: 'audio.enable_transcription', label: '语音转写', type: 'bool', adv: true, hint: '开启后 WS 会多下发 type=9 / 10 文本事件' },
        {
          k: 'vad.type', label: 'VAD 类型', type: 'pills', adv: true,
          options: [{ value: 'server', label: 'server' }, { value: 'semantic', label: 'semantic' }],
          hint: 'server 过滤附和与背景音；semantic 用户开口即打断',
        },
        { k: 'vad.threshold', label: 'VAD 阈值', type: 'number', min: 0, max: 1, adv: true, placeholder: '默认 0.5，越低屏蔽越少' },
        { k: 'vad.silence_duration_ms', label: '静音判定（ms）', type: 'number', adv: true, placeholder: '默认 400，200~6000' },
        { k: 'vad.idle_timeout_ms', label: '主动搭话（ms）', type: 'number', adv: true, placeholder: '默认 0 = 不主动' },
        { k: 'llm.temperature', label: 'temperature', type: 'number', adv: true, placeholder: '默认 0.7' },
        { k: 'llm.max_tokens', label: 'max_tokens', type: 'number', adv: true, placeholder: '默认 50' },
        {
          k: 'rtc.provider', label: 'RTC 供应商', type: 'pills', adv: true,
          options: [{ value: 'artc', label: 'artc' }, { value: 'trtc', label: 'trtc' }, { value: 'agora', label: 'agora' }, { value: 'volcengine', label: '火山' }],
          hint: '不传按 artc；响应 rtc.provider 才是客户端该选的 SDK',
        },
        { k: 'action.enabled', label: '运行时动作匹配', type: 'bool', adv: true, hint: '按用户发言自动选动作，默认 false' },
        { k: 'action.library_id', label: '动作库 ID', type: 'text', adv: true, placeholder: '默认 "0" 即平台默认库' },
        {
          k: 'idle_motion.source', label: '静默小动作来源', type: 'pills', adv: true,
          options: [{ value: 'default', label: '默认库' }, { value: 'custom', label: '只用自定义' }, { value: 'mixed', label: '合并' }],
        },
        { k: 'knowledge_retrieval.enabled', label: '开启知识检索', type: 'bool', adv: true },
        {
          k: 'knowledge_retrieval.provider', label: '知识来源', type: 'pills', adv: true,
          options: [{ value: 'vidu', label: '平台知识库' }, { value: 'self', label: '自有 HTTP' }],
          hint: '选平台知识库时填「知识库 ID」即可，库在「记忆库 › 知识库」分组维护',
        },
        { k: 'knowledge_retrieval.knowledge_base_id', label: '知识库 ID', type: 'text', adv: true, placeholder: 'provider=vidu 时必填' },
        { k: 'memory_retrieval.enabled', label: '开启记忆检索', type: 'bool', adv: true },
        {
          k: 'memory_retrieval.provider', label: '记忆来源', type: 'pills', adv: true,
          options: [{ value: 'vidu', label: '平台记忆' }, { value: 'self', label: '自有 HTTP' }],
        },
        { k: 'memory_retrieval.user_id', label: '终端用户 ID', type: 'text', adv: true, placeholder: '1~64 字符，记忆按它隔离' },
        { k: 'memory_retrieval.enable_write', label: '自动回写记忆', type: 'bool', adv: true, hint: '仅 provider=vidu 生效，用 live_id 当 run_id' },
        AUTH_FIELD,
      ],
      sample: { model: 'vidu-s3', call_mode: 'video' },
    },
    {
      id: 's3-component-create', group: 'S3 组件版', name: '实时会话 · 组件版', method: 'POST', path: '/live/s_avatar/component',
      desc: '实时数字人组件版：你负责语音识别、对话生成与语音合成，平台只把回复渲染成数字人画面并经 RTC 推送。支持 vidu-s3 / vidu-s2 / vidu-s1，先建会话拿 live.id / client_secret，再连 WS 发 conn_init，随后上送裸 PCM 二进制帧 + type=10 回复文本。',
      fields: [
        { k: 'model', label: '模型', type: 'pills', req: true, def: 'vidu-s3', options: ['vidu-s3', 'vidu-s2', 'vidu-s1'], lead: true },
        { k: 'resolution', label: '分辨率', type: 'select', def: '720p', options: ['540p', '720p', '1080p', '2k'], lead: true },
        { k: '__avatar_pick', label: '从人设列表选择', type: 'avatarPick', uiOnly: true, full: true,
          hint: '点「加载」拉取账号已有形象，选中后自动填入下面的形象 ID；也可直接手填 ID 或上传图片' },
        { k: 'avatar_id', label: '形象资产 ID', type: 'text', placeholder: '已有形象填 id', hint: '与「形象图片」二选一，别同时填' },
        {
          k: 'image_uri', label: '形象图片', type: 'images', single: true, max: 1, full: true,
          hint: '公网 URL 或 base64，单人图；≤50MB，base64 需带 data:image/… 前缀',
        },
        {
          k: 'persona', label: '人设', type: 'textarea', req: true, full: true, rows: 4, counter: 50000,
          placeholder: '你是一名友好的客服，表情自然。',
          hint: '必填，5 万字以内；用于指导数字人表现，不负责生成回复内容',
        },
        {
          k: 'managed_rtc.provider', label: '托管 RTC 供应商', type: 'pills', def: 'artc', adv: true,
          options: [{ value: 'artc', label: 'artc' }, { value: 'trtc', label: 'trtc' }, { value: 'agora', label: 'agora' }, { value: 'volcengine', label: '火山' }],
          hint: '不填默认托管 artc；与「自有 RTC」二选一；RTMP 转推仅支持托管 artc',
        },
        { k: 'enable_recording', label: '录播回显', type: 'bool', adv: true, hint: '仅托管房间有效；结束后用「录播查询」取地址' },
        {
          k: 'rtmp_urls', label: 'RTMP 转推地址（JSON 数组）', type: 'json', adv: true, full: true, rows: 2,
          placeholder: '["rtmp://域名/应用/密钥"]',
          hint: '最多 5 项，小写 rtmp:// 开头；仅托管 artc 支持',
        },
        { k: 'action.enabled', label: '运行时动作匹配', type: 'bool', adv: true, hint: '默认 false；按回复文本匹配动作' },
        { k: 'action.library_id', label: '动作库 ID', type: 'text', adv: true, placeholder: '默认 "0" 即平台默认库' },
        {
          k: 'customer_rtc', label: '自有 RTC 配置（JSON）', type: 'json', adv: true, full: true, rows: 3,
          placeholder: '{"provider":"artc","app_id":"…","channel_id":"…","user_id":"…","token":"…"}',
          hint: '与托管 RTC 二选一；token 必填且与频道匹配，有效期需覆盖会话',
        },
        AUTH_FIELD,
      ],
      sample: { model: 'vidu-s3', resolution: '720p' },
    },
    {
      id: 's3-live-get', group: 'S3 实时', name: '查询会话与账单', method: 'GET', path: '/live/v1/lives/{live_id}',
      desc: '按 live_id 查状态与账单：billed_seconds 计费秒数、credits_cost 本次消耗积分。只有 status=ended 才算真正结束。',
      pathParams: [{ k: 'live_id', label: '会话 live_id', req: true, placeholder: '创建响应里的 live.id' }],
      fields: [AUTH_FIELD],
    },
    {
      id: 's3-live-list', group: 'S3 实时', name: '会话历史', method: 'GET', path: '/live/v1/lives',
      desc: '按账号分页拉历史会话，每条带 billed_seconds 与 credits_cost —— 这是实时会话唯一能查账单的地方（没有按时间段的消费流水）。',
      fields: [
        { k: 'pager.page', label: '页码', type: 'number', min: 0, in: 'query', placeholder: '从 0 开始' },
        { k: 'pager.pagesz', label: '每页数量', type: 'number', min: 1, max: 100, in: 'query', placeholder: '默认 10，最大 100' },
        AUTH_FIELD,
      ],
    },
    {
      id: 's3-live-recording', group: 'S3 实时', name: '录播查询', method: 'GET', path: '/live/v1/lives/{live_id}/recording',
      desc: '取整场录播的 MP4 下载地址。需创建时 enable_recording=true；会话结束后约 2 分钟内生成，地址 24 小时有效。',
      pathParams: [{ k: 'live_id', label: '会话 live_id', req: true }],
      fields: [AUTH_FIELD],
    },

    /* ---------------------------------- S3 实时编辑 ---------------------------------- */
    {
      id: 's3-stream-create', group: 'S3 编辑', name: '创建编辑会话', method: 'POST', path: '/live/v1/streams',
      desc: 'S3 实时编辑：上传一路视频，按文字要求实时改画面（换背景/换装/加特效）。model 必须显式写 vidu-s3，漏填会退回 S2。',
      fields: [
        { k: 'model', label: '模型', type: 'pills', req: true, def: 'vidu-s3', options: ['vidu-s3'], lead: true, hint: '不填或空字符串会按 S2 处理，S3 参数会直接报错' },
        {
          k: 'prompt', label: '编辑要求', type: 'textarea', req: true, full: true, rows: 3, counter: 2000,
          placeholder: '将画面背景变为雪山，保留人物动作',
          hint: '最大 8192 字节；参考图用 <Image1> / <Image2> 引用',
        },
        { k: 'images', label: '参考图', type: 'images', max: 2, full: true, hint: '0~2 张，顺序对应 <Image1> / <Image2>' },
        { k: 'enhance', label: '提示词增强', type: 'bool', def: true, hint: '默认 true；已用增强接口拿过 prompt 时传 false，避免重复增强' },
        {
          k: 'resolution', label: '分辨率', type: 'pills', def: '720p', options: ['720p', '1080p'], lead: true,
          hint: 'S3 只支持 720p / 1080p，传 540p 返回 400',
        },
        {
          k: 'moderation', label: '内容审核', type: 'pills', def: 'strict', adv: true,
          options: [{ value: 'strict', label: '严格' }, { value: 'lenient', label: '宽松' }, { value: 'disabled', label: '关闭' }],
          hint: 'disabled 仅对免审账号生效，否则按 strict；审核不过会直接结束整场',
        },
        {
          k: 'managed_rtc.provider', label: '平台房间供应商', type: 'pills', adv: true,
          options: [{ value: 'artc', label: 'artc' }, { value: 'trtc', label: 'trtc' }, { value: 'agora', label: 'agora' }, { value: 'volcengine', label: '火山' }],
          hint: '由平台开房间，直接读响应的 rtc；不能与自有房间同时填',
        },
        {
          k: 'rtmp_urls', label: 'RTMP 转推地址（JSON 数组）', type: 'json', adv: true, full: true, rows: 2,
          placeholder: '["rtmp://live.example.com/app/key"]',
          hint: '最多 5 个 rtmp:// 地址；仅平台 artc 房间支持，不能与自有 RTC 同用',
        },
        AUTH_FIELD,
      ],
      sample: { model: 'vidu-s3', enhance: true },
    },
    {
      id: 's3-stream-recaption', group: 'S3 编辑', name: '提示词增强', method: 'POST', path: '/live/v1/streams/recaption',
      desc: '把口语化的编辑要求改写成更适合模型的完整提示词。免费、不查余额；同一账号同时只能有一个请求，并发会返回 429。',
      fields: [
        {
          k: 'live_type', label: '会话类型', type: 'pills', req: true, def: 'editing', options: ['editing'],
          hint: '固定 editing，省略或传 avatar 都返回 400',
        },
        { k: 'model', label: '模型', type: 'pills', req: true, def: 'vidu-s3', options: ['vidu-s3'] },
        { k: 'scene', label: '场景', type: 'text', adv: true, def: 'editing', hint: '当前仅接受 editing' },
        {
          k: 'prompt', label: '原始要求', type: 'textarea', req: true, full: true, rows: 3, counter: 2000,
          placeholder: '将背景换成雪山，保留人物动作', hint: '最多 8192 字节；返回的 prompt 直接填到创建/修改请求里',
        },
        { k: 'images', label: '参考图', type: 'images', max: 2, full: true, hint: '最多 2 张，增强时用的图要和后续请求一致' },
        {
          k: 'moderation', label: '内容审核', type: 'pills', def: 'strict', adv: true,
          options: [{ value: 'strict', label: '严格' }, { value: 'lenient', label: '宽松' }, { value: 'disabled', label: '关闭' }],
        },
        AUTH_FIELD,
      ],
    },

    /* ---------------------------------- S3 资产 · 音色 ---------------------------------- */
    {
      id: 'voice-clone', group: 'S3 资产', name: '克隆音色', method: 'POST', path: '/live/v1/voices/clone',
      desc: '用 10~20 秒参考音频克隆音色，返回的 voice 名直接填进创建会话的 avatar.voice。每次 899 积分，每个客户前 10 次免费。',
      fields: [
        { k: 'audio_url', label: '参考音频', type: 'audio', req: true, full: true, hint: '公网 URL 或 data URI；WAV(16bit)/MP3/M4A，建议 10~20 秒、最长 60 秒' },
        { k: 'voice', label: '音色名', type: 'text', req: true, placeholder: 'my_voice', hint: '1~16 位，只能数字/字母/下划线，不要和已有重名' },
        { k: 'provider', label: '供应商', type: 'pills', def: 'doubao', options: [{ value: 'doubao', label: 'doubao' }, { value: 'qwen_omni', label: 'qwen_omni' }],
          hint: '音色与供应商绑定，会话里必须用同一 provider；海外 doubao 不支持复刻' },
        { k: 'language', label: '音频语言', type: 'select', adv: true, def: 'zh', options: VOICE_LANGS },
        { k: 'text', label: '参考文本', type: 'textarea', adv: true, full: true, rows: 2, hint: '参考音频里说的内容，便于服务端校验一致性' },
      ],
      sample: { voice: 'my_voice', provider: 'doubao', language: 'zh' },
    },
    {
      id: 'voice-list', group: 'S3 资产', name: '音色列表', method: 'GET', path: '/live/v1/voices',
      desc: '列出本账号克隆出来的音色。空数组只表示返回为空，不一定是克隆失败。',
      fields: [AUTH_FIELD],
    },
    {
      id: 'voice-del', group: 'S3 资产', name: '删除音色', method: 'DELETE', path: '/live/v1/voices/{voice}',
      desc: '删除克隆音色，删除后该音色不能再用于创建会话。',
      pathParams: [{ k: 'voice', label: '音色名', req: true, placeholder: '克隆时用的 voice' }],
      fields: [AUTH_FIELD],
    },

    /* ---------------------------------- S3 资产 · 长期记忆 ---------------------------------- */
    {
      id: 'memory-create', group: 'S3 资产', name: '提取记忆', method: 'POST', path: '/live/v1/memories',
      desc: '把一段对话交给平台提取长期记忆。results 为空数组表示这次没提出新记忆，不是失败。',
      fields: [
        { k: 'user_id', label: '终端用户 ID', type: 'text', req: true, placeholder: 'customer-user-001', hint: '1~64 字符，记忆按它隔离' },
        {
          k: 'messages', label: '对话消息（JSON 数组）', type: 'json', req: true, full: true, rows: 4,
          placeholder: '[{"role":"user","content":"我叫阿澈，常用 Go"},{"role":"assistant","content":"好的"}]',
          hint: '至少一条，元素含 role 与 content',
        },
        { k: 'agent_id', label: '记忆分区', type: 'text', adv: true, placeholder: '≤64 字符，可选' },
        { k: 'run_id', label: '运行标识', type: 'text', adv: true, placeholder: '会话回写时用 live_id' },
        { k: 'metadata', label: '自定义元数据', type: 'json', adv: true, full: true, rows: 2, placeholder: '{"source":"faq"}' },
      ],
    },
    {
      id: 'memory-search', group: 'S3 资产', name: '搜索记忆', method: 'POST', path: '/live/v1/memories/search',
      desc: '按自然语言问题检索某个用户的长期记忆，返回带 score 的命中结果。',
      fields: [
        { k: 'query', label: '检索问题', type: 'text', req: true, full: true, placeholder: '用户叫什么，常用什么语言' },
        { k: 'user_id', label: '终端用户 ID', type: 'text', req: true, placeholder: 'customer-user-001' },
        { k: 'limit', label: '返回条数', type: 'number', min: 1, adv: true, placeholder: '默认 5' },
        { k: 'agent_id', label: '记忆分区', type: 'text', adv: true },
        { k: 'run_id', label: '运行标识', type: 'text', adv: true },
        { k: 'filters', label: '过滤条件', type: 'json', adv: true, full: true, rows: 2 },
      ],
    },
    {
      id: 'memory-list', group: 'S3 资产', name: '记忆列表', method: 'POST', path: '/live/v1/memories/list',
      desc: '分页读取某个用户的记忆。注意这里的页码从 1 开始，和其它列表接口的 pager.page=0 不一样。',
      fields: [
        { k: 'user_id', label: '终端用户 ID', type: 'text', req: true, placeholder: 'customer-user-001' },
        { k: 'page', label: '页码', type: 'number', min: 1, adv: true, placeholder: '从 1 开始' },
        { k: 'page_size', label: '每页条数', type: 'number', min: 1, adv: true, placeholder: '默认 20' },
        { k: 'agent_id', label: '记忆分区', type: 'text', adv: true },
        { k: 'run_id', label: '运行标识', type: 'text', adv: true },
      ],
    },
    {
      id: 'memory-del', group: 'S3 资产', name: '清空记忆', method: 'DELETE', path: '/live/v1/memories',
      desc: '按 user_id 清空该用户的记忆，不是按单条 id 删除。成功返回空对象 {}。',
      fields: [
        { k: 'user_id', label: '终端用户 ID', type: 'text', req: true, in: 'query', placeholder: 'customer-user-001' },
        { k: 'agent_id', label: '记忆分区', type: 'text', adv: true, in: 'query', hint: '可选，进一步缩小删除范围' },
        { k: 'run_id', label: '运行标识', type: 'text', adv: true, in: 'query' },
      ],
    },

    /* ---------------------------------- 知识库 ---------------------------------- */
    {
      id: 'kb-create', group: '知识库', name: '新建知识库', method: 'POST', path: '/live/v1/knowledge-bases',
      desc: '建一个平台知识库容器，供创建会话时 knowledge_retrieval.provider=vidu 引用。每账号最多 100 个库。',
      fields: [
        { k: 'name', label: '库名称', type: 'text', full: true, placeholder: '产品 FAQ', hint: '可留空；≤256 字符' },
      ],
      sample: { name: '产品 FAQ' },
    },
    {
      id: 'kb-list', group: '知识库', name: '知识库列表', method: 'GET', path: '/live/v1/knowledge-bases',
      desc: '分页列出账号下的知识库，返回 total / items / next_page_token。',
      fields: [
        { k: 'pager.page', label: '页码', type: 'number', min: 0, in: 'query', placeholder: '从 0 开始' },
        { k: 'pager.pagesz', label: '每页数量', type: 'number', min: 1, max: 100, in: 'query', placeholder: '默认 10' },
      ],
    },
    {
      id: 'kb-get', group: '知识库', name: '知识库详情', method: 'GET', path: '/live/v1/knowledge-bases/{kb_id}',
      desc: '查单个知识库的 status 与 error_msg。',
      pathParams: [{ k: 'kb_id', label: '知识库 ID', req: true }],
      fields: [],
    },
    {
      id: 'kb-del', group: '知识库', name: '删除知识库', method: 'DELETE', path: '/live/v1/knowledge-bases/{kb_id}',
      desc: '删除知识库，库内文档一并删除；引用它的会话创建会返回 404。',
      pathParams: [{ k: 'kb_id', label: '知识库 ID', req: true }],
      fields: [],
    },
    {
      id: 'kb-doc-add', group: '知识库', name: '添加文档', method: 'POST', path: '/live/v1/knowledge-bases/{kb_id}/documents',
      desc: '把文件同步灌进知识库，成功后立即可检索。单文件 ≤150MB，支持 PDF/DOCX/DOC/TXT/MD/PPT/XLSX/HTML/图片等。',
      pathParams: [{ k: 'kb_id', label: '知识库 ID', req: true }],
      fields: [
        { k: 'file_uri', label: '文件地址', type: 'text', req: true, full: true, placeholder: 'https://example.com/product-faq.txt',
          hint: '平台可访问的地址，不是本机路径' },
        { k: 'name', label: '文档名', type: 'text', hint: '可留空，默认从地址推导；≤256 字符' },
      ],
    },
    {
      id: 'kb-doc-list', group: '知识库', name: '文档列表', method: 'GET', path: '/live/v1/knowledge-bases/{kb_id}/documents',
      desc: '分页列出知识库内的文档。详情返回的 file_uri 是带签名的临时地址，别长期保存。',
      pathParams: [{ k: 'kb_id', label: '知识库 ID', req: true }],
      fields: [
        { k: 'pager.page', label: '页码', type: 'number', min: 0, in: 'query', placeholder: '从 0 开始' },
        { k: 'pager.pagesz', label: '每页数量', type: 'number', min: 1, max: 100, in: 'query', placeholder: '默认 10' },
      ],
    },
    {
      id: 'kb-doc-del', group: '知识库', name: '删除文档', method: 'DELETE', path: '/live/v1/knowledge-bases/{kb_id}/documents/{doc_id}',
      desc: '从知识库移除一篇文档。',
      pathParams: [
        { k: 'kb_id', label: '知识库 ID', req: true },
        { k: 'doc_id', label: '文档 ID', req: true },
      ],
      fields: [],
    },
  ];

  /* ------------------------------ 状态 ------------------------------ */
  const state = {
    configs: [],
    activeId: '',
    endpointId: 'text2video',
    drafts: {},
    history: [],
    response: null,
    task: null,
    tab: 'resp',
    editingConfigId: null,
    sending: false,
    autopoll: true,
    guideOpen: false,
    guideTab: 'start',
    navCollapsed: [],
    agent: { synced: false, count: 0, at: 0, error: '', configs: [] },
    avatarOptions: null,
    // 人设管理聚合页：tab 切换 / 列表分页 / 表单草稿 / 运行结果
    avatarMgr: { tab: 'list', page: 0, pagesz: 10, form: { name: '', image_uri: [], id: '' }, busy: false },
  };
  const poll = { timer: null, id: '', count: 0, running: false };

  /* ------------------------------ 小工具 ------------------------------ */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }
  function escCode(str) {
    return String(str == null ? '' : str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  /* 字段名带点号（avatar.persona / knowledge_retrieval.enabled）时展开成嵌套对象 */
  function setDeep(obj, key, val) {
    const parts = String(key).split('.');
    if (parts.length === 1) { obj[key] = val; return; }
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i += 1) {
      const p = parts[i];
      if (!cur[p] || typeof cur[p] !== 'object' || Array.isArray(cur[p])) cur[p] = {};
      cur = cur[p];
    }
    cur[parts[parts.length - 1]] = val;
  }
  function getDeep(obj, key) {
    if (!obj) return undefined;
    if (key in obj) return obj[key];
    return String(key).split('.').reduce((a, k) => (a == null ? undefined : a[k]), obj);
  }
  function uid() {
    return 'cfg_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }
  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }
  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }
  function fmtTime(ts) {
    const d = new Date(ts);
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }
  function maskKey(key) {
    if (!key) return '未填写 Key';
    if (key.length <= 10) return key.slice(0, 2) + '••••';
    return key.slice(0, 5) + '••••' + key.slice(-4);
  }
  function toast(msg, type = '') {
    const wrap = $('#toastWrap');
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity .2s';
      setTimeout(() => el.remove(), 220);
    }, 2600);
  }
  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      ta.remove();
      return ok;
    }
  }

  /* ------------------------------ 配置管理 ------------------------------ */
  function loadState() {
    const cfgs = read(STORE.configs, []);
    state.configs = Array.isArray(cfgs) ? cfgs.filter((c) => c && c.id) : [];
    state.activeId = localStorage.getItem(STORE.active) || (state.configs[0] ? state.configs[0].id : '');
    if (!state.configs.some((c) => c.id === state.activeId)) {
      state.activeId = state.configs[0] ? state.configs[0].id : '';
    }
    const drafts = read(STORE.drafts, {});
    state.drafts = drafts && typeof drafts === 'object' ? drafts : {};
    const hist = read(STORE.history, []);
    state.history = Array.isArray(hist) ? hist : [];
    const ep = localStorage.getItem(STORE.endpoint);
    if (ep && ENDPOINTS.some((e) => e.id === ep)) state.endpointId = ep;
    state.autopoll = localStorage.getItem(STORE.autopoll) !== '0';
    const nav = read(STORE.navCollapsed, []);
    state.navCollapsed = Array.isArray(nav) ? nav.filter((x) => typeof x === 'string') : [];
  }

  function saveConfigs() {
    if (!write(STORE.configs, state.configs)) toast('配置保存失败：本地存储空间不足', 'err');
  }
  function activeConfig() {
    return state.configs.find((c) => c.id === state.activeId) || null;
  }
  function setActiveConfig(id) {
    state.activeId = id;
    localStorage.setItem(STORE.active, id);
    renderConfigs();
    renderChip();
    renderRequestTab();
    toggleSettings(false);
  }

  function renderConfigs() {
    const box = $('#configList');
    if (!box) return;
    const count = $('#cfgCount');
    if (count) count.textContent = state.configs.length ? `${state.configs.length} 套` : '';
    if (!state.configs.length) {
      box.innerHTML = `<div class="cfg-empty">还没有配置<br /><span>点击下方按钮添加 API Key</span></div>`;
      return;
    }
    const check = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m4 12.5 5 5L20 6.5"/></svg>';
    box.innerHTML = state.configs.map((c) => `
      <div class="config-item ${c.id === state.activeId ? 'active' : ''}" data-id="${esc(c.id)}">
        <span class="cfg-check">${c.id === state.activeId ? check : ''}</span>
        <span class="ci-main">
          <span class="ci-name">${esc(c.name)}</span>
          <span class="ci-sub">${esc(maskKey(c.apiKey))}</span>
        </span>
        <span class="ci-actions">
          <button class="icon-btn sm" data-act="edit" type="button" title="编辑">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
          </button>
          <button class="icon-btn sm danger" data-act="delete" type="button" title="删除">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16M10 11v6M14 11v6"/><path d="M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>
          </button>
        </span>
      </div>`).join('');
  }

  // 设置入口在顶栏：未配置 Key 时齿轮上挂一个黄点，配置后显示当前配置名
  function renderChip() {
    const cfg = activeConfig();
    const dot = $('#setDot');
    if (dot) dot.hidden = !!cfg;
    const btn = $('#settingsBtn');
    if (btn) {
      btn.title = cfg ? `设置 · 当前：${cfg.name}（${maskKey(cfg.apiKey)}）` : '设置 · 尚未配置 API Key';
    }
  }

  function toggleSettings(open) {
    const menu = $('#settingsMenu');
    const btn = $('#settingsBtn');
    if (!menu || !btn) return;
    const next = typeof open === 'boolean' ? open : menu.hidden;
    menu.hidden = !next;
    btn.classList.toggle('open', next);
    btn.setAttribute('aria-expanded', String(next));
    if (next) syncThemeSeg();
  }

  // 主题分段控件跟随实际主题
  function syncThemeSeg() {
    const cur = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    $$('#themeSeg .seg-btn').forEach((b) => {
      const on = b.dataset.themeVal === cur;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', String(on));
    });
  }

  function openConfigDialog(id) {
    state.editingConfigId = id || null;
    const cfg = id ? state.configs.find((c) => c.id === id) : null;
    $('#configDialogTitle').textContent = cfg ? '编辑 API 配置' : '新增 API 配置';
    $('#cfgName').value = cfg ? cfg.name : '';
    $('#cfgKey').value = cfg ? cfg.apiKey : '';
    $('#cfgKey').type = 'password';
    $('#toggleKeyBtn').textContent = '显示';
    $('#cfgBase').value = cfg ? cfg.baseUrl || DEFAULT_BASE : DEFAULT_BASE;
    $('#cfgAuth').value = cfg ? cfg.auth || 'Token' : 'Token';
    $('#cfgNote').value = cfg ? cfg.note || '' : '';
    $('#cfgError').classList.add('hidden');
    $('#configDialog').showModal();
    setTimeout(() => $('#cfgName').focus(), 30);
  }

  function saveConfigFromDialog() {
    const name = $('#cfgName').value.trim();
    const apiKey = $('#cfgKey').value.trim();
    let baseUrl = $('#cfgBase').value.trim() || DEFAULT_BASE;
    const auth = $('#cfgAuth').value;
    const note = $('#cfgNote').value.trim();
    const errBox = $('#cfgError');

    const fail = (msg) => {
      errBox.textContent = msg;
      errBox.classList.remove('hidden');
    };
    if (!name) return fail('请填写配置名称');
    if (!apiKey) return fail('请填写 API Key');
    if (!/^https?:\/\/.+/i.test(baseUrl)) return fail('Base URL 需要以 http:// 或 https:// 开头');
    baseUrl = baseUrl.replace(/\/+$/, '');

    if (state.editingConfigId) {
      const cfg = state.configs.find((c) => c.id === state.editingConfigId);
      if (cfg) Object.assign(cfg, { name, apiKey, baseUrl, auth, note });
    } else {
      const cfg = { id: uid(), name, apiKey, baseUrl, auth, note, createdAt: Date.now() };
      state.configs.push(cfg);
      state.activeId = cfg.id;
      localStorage.setItem(STORE.active, cfg.id);
    }
    saveConfigs();
    renderConfigs();
    renderChip();
    renderRequestTab();
    $('#configDialog').close();
    toast(state.editingConfigId ? '配置已更新' : '配置已添加并设为当前', 'ok');
    state.editingConfigId = null;
  }

  async function deleteConfig(id) {
    const cfg = state.configs.find((c) => c.id === id);
    if (!cfg) return;
    const ok = await confirmDialog('删除配置', `确定删除「${cfg.name}」吗？删除后本地保存的 Key 将一并移除。`);
    if (!ok) return;
    state.configs = state.configs.filter((c) => c.id !== id);
    if (state.activeId === id) {
      state.activeId = state.configs[0] ? state.configs[0].id : '';
      localStorage.setItem(STORE.active, state.activeId);
    }
    saveConfigs();
    renderConfigs();
    renderChip();
    renderRequestTab();
    toast('配置已删除');
  }

  function confirmDialog(title, text, okText = '删除') {
    return new Promise((resolve) => {
      const dlg = $('#confirmDialog');
      $('#confirmTitle').textContent = title;
      $('#confirmText').textContent = text;
      $('#confirmOk').textContent = okText;
      const done = (v) => {
        dlg.close();
        resolve(v);
      };
      $('#confirmOk').onclick = () => done(true);
      $('#confirmCancel').onclick = () => done(false);
      dlg.oncancel = () => resolve(false);
      dlg.showModal();
    });
  }

  /* ------------------------------ 接口目录 ------------------------------ */
  function currentEndpoint() {
    return ENDPOINTS.find((e) => e.id === state.endpointId) || ENDPOINTS[0];
  }

  const ICONS = {
    video: '<rect x="3" y="6" width="12.6" height="12" rx="3"/><path d="m15.6 12 5.4-3v6l-5.4-3Z"/>',
    image: '<rect x="3" y="4.5" width="18" height="15" rx="3"/><circle cx="8.6" cy="10" r="1.5"/><path d="m4 17.5 4.8-4.6 3.6 3.4 3.2-3 4.4 4.2"/>',
    layers: '<path d="m12 3.5 8.5 4.6-8.5 4.6L3.5 8.1 12 3.5Z"/><path d="m4.4 12.6 7.6 4.1 7.6-4.1"/><path d="m4.4 16.6 7.6 4.1 7.6-4.1"/>',
    frames: '<rect x="3" y="6" width="7" height="12" rx="2"/><rect x="14" y="6" width="7" height="12" rx="2"/><path d="m10.6 10.4 1.7 1.6-1.7 1.6"/>',
    film: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M8 5v14M16 5v14M3 12h18"/>',
    upscale: '<path d="M4 15.5V4h11.5"/><path d="m4 4 7 7"/><path d="M20 8.5V20H8.5"/><path d="m20 20-7-7"/>',
    mic: '<rect x="9" y="3" width="6" height="10" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>',
    wave: '<path d="M3 12h2l2-5 3 10 3-13 3 15 2-7h3"/>',
    timeline: '<path d="M3 12h18"/><circle cx="8" cy="12" r="2.2"/><circle cx="15.5" cy="12" r="2.2"/>',
    sparkle: '<path d="m12 4 1.9 4.9L19 11l-5.1 2.1L12 18l-1.9-4.9L5 11l5.1-2.1L12 4Z"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    stop: '<circle cx="12" cy="12" r="8.5"/><path d="M9.5 9.5h5v5h-5z"/>',
    wallet: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10.5h18"/><circle cx="16.8" cy="15" r="1"/>',
    avatar: '<circle cx="12" cy="8.2" r="3.6"/><path d="M5 20c0-3.7 3.1-6.2 7-6.2s7 2.5 7 6.2"/><path d="M18.6 5.4a2.6 2.6 0 0 0 2.4 2.4"/>',
    edit: '<path d="m4 20 .9-3.7L15.6 5.6a1.9 1.9 0 0 1 2.7 0l1.1 1.1a1.9 1.9 0 0 1 0 2.7L8.7 20.1 5 21l-1-1Z"/><path d="m14.4 6.8 2.8 2.8"/>',
    audiofile: '<path d="M9 18V6l10-2v12"/><circle cx="7" cy="18" r="2.2"/><circle cx="17" cy="16" r="2.2"/>',
    broadcast: '<circle cx="12" cy="12" r="2.4"/><path d="M8.4 15.6a5 5 0 0 1 0-7.2M15.6 8.4a5 5 0 0 1 0 7.2"/><path d="M5.6 18.4a9 9 0 0 1 0-12.8M18.4 5.6a9 9 0 0 1 0 12.8"/>',
    db: '<ellipse cx="12" cy="6" rx="7" ry="2.8"/><path d="M5 6v6c0 1.6 3.1 2.8 7 2.8s7-1.2 7-2.8V6"/><path d="M5 12v6c0 1.6 3.1 2.8 7 2.8s7-1.2 7-2.8v-6"/>',
    book: '<path d="M4 5.2A2.2 2.2 0 0 1 6.2 3H19v15H6.4A2.4 2.4 0 0 0 4 20.4V5.2Z"/><path d="M4 20.4A2.4 2.4 0 0 1 6.4 18H19v3H6.4"/><path d="M8.5 7.5h6"/>',
    list: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.8" cy="6.5" r="1.1"/><circle cx="4.8" cy="12" r="1.1"/><circle cx="4.8" cy="17.5" r="1.1"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
  };

  const EP_ICON = {
    text2video: 'video',
    img2video: 'image',
    reference2video: 'layers',
    'start-end2video': 'frames',
    template2video: 'film',
    'template-story': 'film',
    'upscale-new': 'upscale',
    'lip-sync': 'mic',
    's-avatar': 'avatar',
    's-editing': 'edit',
    's-avatar-realtime': 'avatar',
    text2audio: 'wave',
    timing2audio: 'timeline',
    'prompt-recommendation': 'sparkle',
    reference2image: 'image',
    'task-detail': 'search',
    'task-cancel': 'stop',
    credits: 'wallet',
    'avatar-manager': 'avatar',
    's3-live-create': 'avatar',
    's3-live-get': 'search',
    's3-live-list': 'timeline',
    's3-live-recording': 'film',
    's3-stream-create': 'edit',
    's3-stream-recaption': 'sparkle',
    'voice-clone': 'mic',
    'voice-list': 'wave',
    'voice-del': 'stop',
    'memory-create': 'layers',
    'memory-search': 'search',
    'memory-list': 'timeline',
    'memory-del': 'stop',
    'kb-create': 'audiofile',
    'kb-list': 'layers',
    'kb-get': 'search',
    'kb-del': 'stop',
    'kb-doc-add': 'audiofile',
    'kb-doc-list': 'timeline',
    'kb-doc-del': 'stop',
  };

  function iconSvg(key, size = 15) {
    const path = ICONS[key] || ICONS.video;
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
  }

  /* 侧栏导航树：一级业务线 → 二级功能分组 → 接口，三级固定层级。
     层级不靠图标，靠字号 + 缩进；ids 顺序即展示顺序，
     未在此列出的接口会落到「其他」兜底分组，不会漏。 */
  const NAV_TREE = [
    {
      id: 'video',
      name: '视频生成',
      ids: ['text2video', 'img2video', 'reference2video', 'start-end2video', 'template2video', 'template-story', 'upscale-new', 'prompt-recommendation'],
    },
    {
      id: 'image',
      name: '图像生成',
      ids: ['reference2image'],
    },
    {
      id: 'audio',
      name: '音频生成',
      ids: ['text2audio', 'timing2audio', 'voice-clone', 'voice-list', 'voice-del'],
    },
    {
      id: 'human',
      name: '数字人',
      // 创建类入口平铺在顶部；查询/流式按二级分组排在下面
      // 4 个人设 API 收进「人设管理」聚合页，侧栏只留一个入口
      ids: ['s3-live-create', 's3-component-create', 's-editing', 'lip-sync', 'avatar-manager'],
      groups: [
        { name: '实时会话', ids: ['s3-live-get', 's3-live-list', 's3-live-recording'] },
        { name: '流式编辑', ids: ['s3-stream-create', 's3-stream-recaption'] },
      ],
    },
    {
      id: 'memory',
      name: '记忆库',
      // 长期记忆平铺；知识库是会话检索用的另一类上下文，按分组收在下面
      ids: ['memory-create', 'memory-search', 'memory-list', 'memory-del'],
      groups: [
        { name: '知识库', ids: ['kb-create', 'kb-list', 'kb-get', 'kb-del', 'kb-doc-add', 'kb-doc-list', 'kb-doc-del'] },
      ],
    },
    {
      id: 'account',
      name: '账户与任务',
      ids: ['task-detail', 'task-cancel', 'credits'],
    },
  ];

  /* 把 NAV_TREE 解析成带真实接口对象的章节；接口缺失自动跳过，多余接口自动兜底。
     已移除的旧入口放进隐藏集合，避免落到「其他接口」再次出现。 */
  const HIDDEN_NAV_IDS = new Set(['s-avatar', 'avatar-asset-create', 'avatar-asset-list', 'avatar-asset-get', 'avatar-asset-del']);

  function navSections() {
    const byId = new Map(ENDPOINTS.map((ep) => [ep.id, ep]));
    const used = new Set(HIDDEN_NAV_IDS);
    const resolve = (ids) => (ids || []).map((id) => byId.get(id)).filter(Boolean);
    const sections = NAV_TREE.map((sec) => {
      const items = resolve(sec.ids);
      items.forEach((ep) => used.add(ep.id));
      const groups = (sec.groups || []).map((g) => {
        const gi = resolve(g.ids);
        gi.forEach((ep) => used.add(ep.id));
        return { name: g.name, items: gi };
      }).filter((g) => g.items.length);
      const total = items.length + groups.reduce((n, g) => n + g.items.length, 0);
      return { id: sec.id, name: sec.name, items, groups, count: total };
    }).filter((sec) => sec.count);
    const rest = ENDPOINTS.filter((ep) => !used.has(ep.id));
    if (rest.length) {
      sections.push({ id: 'other', name: '其他接口', items: rest, groups: [], count: rest.length });
    }
    return sections;
  }

  function groupNames() {
    return navSections().flatMap((sec) => sec.groups.map((g) => g.name));
  }

  /* 移动端：侧栏抽屉的开关（桌面端不生效，只是加个无副作用的类名） */
  function setSideDrawer(open) {
    const bar = $('#sidebar');
    const scrim = $('#sideScrim');
    const btn = $('#menuBtn');
    if (!bar) return;
    bar.classList.toggle('open', open);
    if (btn) {
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.setAttribute('aria-label', open ? '关闭接口列表' : '打开接口列表');
    }
    if (!scrim) return;
    if (open) {
      scrim.hidden = false;
      void scrim.offsetWidth; // 强制回流，否则 transition 不触发
      scrim.classList.add('open');
    } else {
      scrim.classList.remove('open');
      setTimeout(() => {
        if (!bar.classList.contains('open')) scrim.hidden = true;
      }, 220);
    }
  }

  function navItemHtml(ep) {
    return `
      <button class="nav-item ${ep.id === state.endpointId ? 'active' : ''}" data-ep="${esc(ep.id)}" type="button" title="${esc(ep.method + ' ' + ep.path)}">
        <span class="nav-name">${esc(ep.name)}</span>
        <span class="nav-m ${ep.method.toLowerCase()}">${ep.method}</span>
      </button>`;
  }

  function renderEndpointNav(keepManual = false) {
    const sections = navSections();
    const collapsed = new Set(state.navCollapsed || []);
    // 首次渲染 / 切换接口时展开当前分类，避免选中项被折叠藏起来；
    // 手动折叠时不还原，否则这一栏永远折不上。
    const activeSec = sections.find((sec) => sec.items.some((ep) => ep.id === state.endpointId)
      || sec.groups.some((g) => g.items.some((ep) => ep.id === state.endpointId)));
    if (activeSec && !keepManual) collapsed.delete(activeSec.id);

    $('#endpointCount').textContent = ENDPOINTS.filter((ep) => !ep.virtual).length + ' 个接口';
    $('#endpointNav').innerHTML = sections.map((sec) => {
      const isOpen = !collapsed.has(sec.id);
      // 平铺项照常直出；有子分组的再按二级菜单展示，两者可共存
      // （数字人栏目：实时会话/编辑平铺在顶部，人设管理作为二级分组收拢）
      const flatHtml = sec.items.length
        ? `<div class="nav-flat">${sec.items.map(navItemHtml).join('')}</div>`
        : '';
      const groupHtml = sec.groups.map((g) => `
            <div class="nav-group">
              <div class="nav-group-head">
                <span class="nav-g-name">${esc(g.name)}</span>
                <span class="nav-g-count">${g.items.length}</span>
              </div>
              ${g.items.map(navItemHtml).join('')}
            </div>`).join('');
      const body = flatHtml + groupHtml;
      return `
      <div class="nav-sec ${isOpen ? '' : 'collapsed'}" data-sec="${esc(sec.id)}">
        <button class="nav-sec-head" data-sec-toggle="${esc(sec.id)}" type="button" aria-expanded="${isOpen ? 'true' : 'false'}">
          <span class="nav-sec-name">${esc(sec.name)}</span>
          <span class="nav-sec-count">${sec.count}</span>
          <span class="nav-chev">${iconSvg('chevron', 12)}</span>
        </button>
        <div class="nav-sec-body">${body}</div>
      </div>`;
    }).join('');
  }

  function toggleNavSection(id) {
    const set = new Set(state.navCollapsed || []);
    if (set.has(id)) set.delete(id); else set.add(id);
    state.navCollapsed = [...set];
    try { localStorage.setItem(STORE.navCollapsed, JSON.stringify(state.navCollapsed)); } catch (e) { /* 忽略隐私模式写入失败 */ }
    renderEndpointNav(true);
  }

  /* ------------------------------ 表单 ------------------------------ */
  function draftOf(id) {
    if (!state.drafts[id] || typeof state.drafts[id] !== 'object') state.drafts[id] = {};
    return state.drafts[id];
  }

  function ensureDefaults(ep) {
    const d = draftOf(ep.id);
    if (!('__path' in d)) d.__path = '';
    (ep.pathParams || []).forEach((p) => {
      if (!(p.k in d)) d[p.k] = '';
    });
    (ep.fields || []).forEach((f) => {
      if (f.k in d) {
        // 老草稿里必填字段存了空值，按最新默认值回填（如 credits 的 show_detail）
        if (f.req && (d[f.k] === '' || d[f.k] === undefined) && f.def !== undefined && f.type !== 'images') {
          d[f.k] = Array.isArray(f.def) ? f.def.slice() : String(f.def);
        }
        return;
      }
      if (f.type === 'images') d[f.k] = [];
      else if (f.type === 'chips') d[f.k] = Array.isArray(f.def) ? f.def.slice() : [];
      else if (f.type === 'bool') d[f.k] = f.def === undefined ? '' : String(f.def);
      else if (f.def !== undefined) d[f.k] = String(f.def);
      else d[f.k] = '';
    });
  }

  function fieldVisible(f, d) {
    if (typeof f.showIf === 'function') {
      try { return !!f.showIf(d); } catch (e) { return true; }
    }
    return true;
  }

  function selectOptions(f) {
    return (f.options || []).map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  }

  const MODEL_FAMILY_ORDER = ['Vidu Q4', 'Vidu Q3', 'Vidu Q2', 'Vidu Q1', 'Vidu 2.x', 'Vidu Audio'];

  function modelGroups(options) {
    const map = new Map();
    (options || []).forEach((id) => {
      const spec = MODEL_SPECS[id];
      const fam = spec ? spec.family : '其他';
      if (!map.has(fam)) map.set(fam, []);
      map.get(fam).push(id);
    });
    const known = MODEL_FAMILY_ORDER.filter((f) => map.has(f));
    const unknown = [...map.keys()].filter((f) => !MODEL_FAMILY_ORDER.includes(f));
    return known.concat(unknown).map((fam) => ({ fam, ids: map.get(fam) }));
  }

  function renderModelField(f, d, v) {
    const cur = v === undefined || v === null ? '' : String(v);
    const known = (f.options || []).includes(cur) && !!MODEL_SPECS[cur];
    const custom = !!d['__custom_' + f.k] || (cur !== '' && !known);
    const spec = known ? MODEL_SPECS[cur] : null;
    const groups = modelGroups(f.options);

    const select = `<select data-k="${f.k}" data-model="1" title="${esc(f.hint || '')}">
      ${f.req ? '' : `<option value="" ${cur === '' && !custom ? 'selected' : ''}>不传</option>`}
      ${groups.map((g) => `<optgroup label="${esc(g.fam)}">
        ${g.ids.map((id) => `<option value="${esc(id)}" ${cur === id && !custom ? 'selected' : ''}>${esc(MODEL_SPECS[id].label)}</option>`).join('')}
      </optgroup>`).join('')}
      <option value="__custom__" ${custom ? 'selected' : ''}>自定义模型 ID…</option>
    </select>`;

    const customInput = custom
      ? `<input type="text" class="model-custom" data-k="${f.k}" data-model-custom="1" value="${esc(cur)}" placeholder="填写模型 id，例如 viduq3-pro" spellcheck="false" />`
      : '';

    const info = spec ? `时长 ${spec.dur} · 分辨率 ${spec.res}` : (f.hint || '');

    return select + customInput + (info ? `<span class="field-hint">${esc(info)}</span>` : '');
  }

  /* 人设列表快速选择：从账号已创建的形象里挑一个，自动填入当前接口的形象 ID */
  function avatarPickHtml(f, d) {
    const list = Array.isArray(state.avatarOptions) ? state.avatarOptions : [];
    const opts = list.map((a) => {
      const id = String(a.id || '');
      const name = String(a.name || id.slice(0, 8));
      const status = String(a.status || '');
      return `<option value="${esc(id)}">${esc(name)}${status && status !== 'success' ? ` · ${esc(status)}` : ''}</option>`;
    }).join('');
    const loading = state.avatarOptions === null;
    const target = state.endpointId === 's3-component-create' ? 'avatar_id' : 'avatar.id';
    return `<div class="avatar-pick" data-avatar-pick="${esc(target)}">
      <select data-avatar-select ${list.length ? '' : 'disabled'}>
        <option value="">${loading ? '加载中…' : (list.length ? '选择已有形象…' : '暂无形象，可先去「创建人设」')}</option>
        ${opts}
      </select>
      <button class="mini-btn" type="button" data-avatar-load ${loading ? 'disabled' : ''}>${loading ? '加载中' : '加载列表'}</button>
    </div>`;
  }

  async function loadAvatarOptions(force = false) {
    if (state.avatarOptions !== null && !force) return;
    const cfg = activeConfig();
    if (!cfg || !cfg.apiKey) {
      state.avatarOptions = [];
      renderForm();
      toast('请先配置 API Key，才能加载人设列表', 'warn');
      return;
    }
    state.avatarOptions = null;
    renderForm();
    try {
      const base = ((cfg.baseUrl) || DEFAULT_BASE).replace(/\/+$/, '');
      const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
      const authType = cfg.auth || 'Token';
      if (authType !== 'none') headers.Authorization = (authType === 'Bearer' ? 'Bearer ' : 'Token ') + cfg.apiKey;
      const data = await proxyFetch({
        url: `${base}/live/v1/avatars?pager.page=0&pager.pagesz=100`,
        method: 'GET',
        headers,
      });
      let json = null;
      try { json = data.body ? JSON.parse(data.body) : null; } catch (e) { json = null; }
      const raw = Array.isArray(json) ? json
        : (json && Array.isArray(json.avatars) ? json.avatars
          : (json && Array.isArray(json.data) ? json.data : (json && json.data && Array.isArray(json.data.list) ? json.data.list : [])));
      state.avatarOptions = raw.map((a) => ({
        id: String(a.id || a.avatar_id || ''),
        name: String(a.name || a.avatar_name || ''),
        status: String(a.status || ''),
      })).filter((a) => a.id);
      renderForm();
      toast(`已加载 ${state.avatarOptions.length} 个人设`, 'ok');
    } catch (e) {
      state.avatarOptions = [];
      renderForm();
      toast('人设列表加载失败：' + e.message, 'err');
    }
  }

  function renderField(f, d) {
    const v = d[f.k];
    const cls = 'field' + (f.full || f.type === 'textarea' || f.type === 'images' || f.type === 'json' || f.type === 'jsonstr' || f.type === 'audio' ? ' full' : '');
    let control = '';

    switch (f.type) {
      case 'model':
        control = renderModelField(f, d, v);
        break;
      case 'textarea':
        control = `<div class="ta-wrap">
          <textarea data-k="${f.k}" rows="${f.rows || 4}" placeholder="${esc(f.placeholder || '')}">${esc(v || '')}</textarea>
          ${f.counter ? `<span class="char-count" data-max="${f.counter}">${String(v || '').length}/${f.counter}</span>` : ''}
        </div>`;
        break;
      case 'json':
        control = `<textarea data-k="${f.k}" data-type="json" rows="${f.rows || 6}" spellcheck="false" placeholder="${esc(f.placeholder || '')}">${esc(v || '')}</textarea>`;
        break;
      case 'jsonstr':
        control = `<textarea data-k="${f.k}" data-type="json" rows="${f.rows || 3}" spellcheck="false" placeholder="${esc(f.placeholder || '')}">${esc(v || '')}</textarea>`;
        break;
      case 'audio':
        control = audioHtml(f, d);
        break;
      case 'number':
        control = `<input type="number" data-k="${f.k}" value="${esc(v)}" ${f.min !== undefined ? `min="${f.min}"` : ''} ${f.max !== undefined ? `max="${f.max}"` : ''} ${f.step ? `step="${f.step}"` : ''} placeholder="${esc(f.placeholder || '不传')}" />`;
        break;
      case 'select': {
        const opts = selectOptions(f);
        control = `<select data-k="${f.k}">
          ${f.req ? '' : `<option value="" ${v === '' || v === undefined ? 'selected' : ''}>不传</option>`}
          ${opts.map((o) => `<option value="${esc(o.value)}" ${String(v) === String(o.value) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
        </select>`;
        break;
      }
      case 'combo':
        control = `<input type="text" data-k="${f.k}" value="${esc(v)}" list="dl-${f.k}" placeholder="${esc(f.placeholder || '选择或输入')}" />
          <datalist id="dl-${f.k}">${(f.options || []).map((o) => `<option value="${esc(o)}"></option>`).join('')}</datalist>`;
        break;
      case 'pills':
      case 'chips': {
        const opts = f.type === 'chips' ? (f.options || []).map((o) => ({ value: o, label: o })) : selectOptions(f);
        const cur = f.type === 'chips'
          ? (Array.isArray(v) ? (v[0] || '') : (v || ''))
          : (v === undefined || v === null ? '' : String(v));
        const allowEmpty = !f.req && !f.def;
        control = `<select data-k="${f.k}" title="${esc(f.hint || '')}">
          ${allowEmpty ? `<option value="" ${cur === '' ? 'selected' : ''}>不传</option>` : ''}
          ${opts.map((o) => `<option value="${esc(o.value)}" ${cur === String(o.value) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
        </select>`;
        break;
      }
      case 'bool': {
        const cur = v === true || v === 'true' ? 'true' : v === false || v === 'false' ? 'false' : '';
        control = `<select data-k="${f.k}">
          ${f.req ? '' : `<option value="" ${cur === '' ? 'selected' : ''}>不传</option>`}
          <option value="true" ${cur === 'true' ? 'selected' : ''}>true</option>
          <option value="false" ${cur === 'false' ? 'selected' : ''}>false</option>
        </select>`;
        break;
      }
      case 'avatarPick':
        control = avatarPickHtml(f, d);
        break;
      case 'images':
        control = imagesHtml(f, d);
        break;
      default:
        control = `<input type="text" data-k="${f.k}" value="${esc(v)}" placeholder="${esc(f.placeholder || '')}" spellcheck="false" />`;
    }

    const showHint = f.hint && f.type !== 'model' && f.type !== 'images';
    return `<div class="${cls}">
      <span class="field-label">${esc(f.label)} ${f.req ? '<i>*</i>' : ''} <code>${esc(f.k)}</code></span>
      ${control}
      ${showHint ? `<span class="field-hint">${esc(f.hint)}</span>` : ''}
    </div>`;
  }

  function audioHtml(f, d) {
    const v = d[f.k] == null ? '' : String(d[f.k]);
    const playable = /^(https?:\/\/|data:audio\/)/i.test(v);
    let sizeTxt = '';
    if (v.startsWith('data:')) {
      const b64 = v.slice(v.indexOf(',') + 1);
      const kb = Math.round((b64.length * 0.75) / 1024);
      sizeTxt = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
    }
    return `<div class="audio-box" data-aud="${f.k}">
      <div class="audio-row">
        <span class="aud-ico">${iconSvg('audiofile', 14)}</span>
        <input type="text" data-k="${f.k}" value="${esc(v)}" placeholder="音频 URL，或点右侧选本地文件" spellcheck="false" />
        <button class="mini-btn" type="button" data-audpick="${f.k}">本地</button>
        ${v ? `<button class="icon-btn sm danger" type="button" data-audclear="${f.k}" title="清空">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6 6 18"/></svg>
        </button>` : ''}
      </div>
      ${playable ? `<div class="aud-meta">
        <audio controls preload="none" src="${esc(v)}"></audio>
        ${sizeTxt ? `<span class="field-hint">Base64 · ${sizeTxt}</span>` : ''}
      </div>` : ''}
      ${v && !playable ? '<span class="field-hint warn">不是可用的音频地址，请填 http(s) 链接或选本地文件</span>' : ''}
    </div>`;
  }

  function imagesHtml(f, d) {
    const arr = Array.isArray(d[f.k]) ? d[f.k] : [];
    const rows = arr.map((url, i) => `
      <div class="img-row" data-idx="${i}">
        <div class="thumb">${url ? (/^data:/.test(url) || /^https?:/i.test(url)
          ? `<img src="${esc(url)}" alt="" onerror="this.replaceWith(document.createTextNode('…'))" />`
          : '…') : '空'}</div>
        <input type="text" data-img="${i}" value="${esc(url)}" placeholder="图片 URL 或 data:image/...;base64,..." spellcheck="false" />
        <div class="img-tools">
          <button class="mini-btn" type="button" data-upload="${i}" title="选择本地图片转 Base64">本地</button>
          <button class="icon-btn sm danger" type="button" data-remove="${i}" title="移除">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6 6 18"/></svg>
          </button>
        </div>
      </div>`).join('');

    const full = f.max && arr.length >= f.max;
    const zone = full ? '' : `
      <button class="drop-zone${rows ? ' compact' : ''}" type="button" data-pickimg="${f.k}">
        <svg class="dz-ico" viewBox="0 0 24 24" width="${rows ? 14 : 20}" height="${rows ? 14 : 20}" fill="none" stroke="currentColor" stroke-width="1.6">
          <path d="M12 16V4m0 0 4 4m-4-4-4 4"/><path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>
        </svg>
        <span class="dz-main">${rows ? '继续添加' : '添加图片'}${f.max ? ` · ${arr.length}/${f.max}` : ''}</span>
        ${rows ? '' : `<span class="dz-sub">${esc(f.hint || '点击选择本地图片，或把文件拖进来')}</span>`}
        <span class="dz-alt" data-addimg="${f.k}">${rows ? '填 URL' : '或手动填写图片 URL'}</span>
      </button>`;

    return `<div class="img-list" data-imgs="${f.k}">
      ${rows}
      ${zone}
      ${full ? `<span class="field-hint">已达上限 ${f.max} 张</span>` : ''}
    </div>`;
  }

  function promptHtml(f, d) {
    const v = d[f.k] == null ? '' : String(d[f.k]);
    const max = f.counter || 2000;
    return `<div class="prompt-area" data-prompt="${f.k}">
      <div class="prompt-head">
        <span class="prompt-label">${esc(f.label)} ${f.req ? '<i>*</i>' : ''}</span>
        <span class="char-count" data-max="${max}">${v.length}/${max}</span>
      </div>
      <textarea data-k="${f.k}" rows="${f.rows || 4}" placeholder="${esc(f.placeholder || '输入详细的描述…')}">${esc(v)}</textarea>
      ${f.hint ? `<span class="field-hint">${esc(f.hint)}</span>` : ''}
    </div>`;
  }

  /* 数字人实时会话预览台：左侧形象画面 + 右侧对话，参数跟随表单草稿实时联动 */
  const LIVE_PREVIEW_TABS = ['对话', '朗读', '动作', '纯对话'];
  const LIVE_PREVIEW_PLACEHOLDERS = {
    '对话': '输入你想说的话…',
    '朗读': '输入要朗读的文字…',
    '动作': '输入动作指令，如：挥手、微笑…',
    '纯对话': '输入你想说的话…',
  };

  function livePreviewState() {
    if (!state.livePreview) state.livePreview = {};
    if (!state.livePreview[state.endpointId]) {
      state.livePreview[state.endpointId] = { connected: false, tab: '对话', messages: [], text: '', ratio: '9:16' };
    }
    if (!state.livePreview[state.endpointId].ratio) state.livePreview[state.endpointId].ratio = '9:16';
    return state.livePreview[state.endpointId];
  }

  function livePreviewHtml(ep) {
    if (ep.id !== 's3-live-create' && ep.id !== 's3-component-create') return '';
    const component = ep.id === 's3-component-create';
    const d = draftOf(ep.id);
    const s = livePreviewState();
    const model = d.model || 'vidu-s3';
    const resolution = d.resolution || '720p';
    const voice = component ? 'Tina' : (d['avatar.voice'] || 'Tina');
    const imageKey = component ? 'image_uri' : 'avatar.image_uri';
    const avatarArr = Array.isArray(d[imageKey]) ? d[imageKey] : [];
    const avatarUrl = avatarArr.find((u) => /^(data:|https?:)/i.test(u || '')) || '';

    const msgHtml = s.messages.length
      ? s.messages.map((m) => `<div class="lp-msg ${m.role === 'me' ? 'me' : 'ai'}"><span class="lp-who">${m.role === 'me' ? '我' : '数字人'}</span><div class="lp-bubble">${esc(m.text)}</div></div>`).join('')
      : `<div class="lp-empty">${s.connected ? '开始聊天吧，输入一句话试试' : '开始通话后即可发送'}</div>`;

    return `<div class="live-preview" data-live-preview>
      <div class="lp-head">
        <div class="lp-title"><span class="lp-badge">实时预览</span><strong>${component ? '组件版' : '标准版'}</strong></div>
        <div class="lp-ratio" role="group" aria-label="画面比例">
          <button type="button" data-lp-ratio="9:16" class="${s.ratio === '9:16' ? 'active' : ''}">9:16</button>
          <button type="button" data-lp-ratio="16:9" class="${s.ratio === '16:9' ? 'active' : ''}">16:9</button>
        </div>
      </div>
      <div class="lp-grid">
        <div class="lp-stage">
          <div class="lp-screen ratio-${s.ratio === '16:9' ? 'wide' : 'tall'} ${s.camera === false ? 'off' : ''}">
            ${avatarUrl ? `<img src="${esc(avatarUrl)}" alt="数字人形象" />` : `<div class="lp-ph"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg><span>形象预览</span></div>`}
            ${s.camera === false ? '<div class="lp-off">画面已关闭</div>' : ''}
            <span class="lp-state ${s.connected ? 'on' : ''}">${s.connected ? '通话中' : '待连接'}</span>
            <button class="lp-full" type="button" data-lp-act="fullscreen" title="全屏查看" aria-label="全屏查看">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/></svg>
            </button>
          </div>
          <div class="lp-name">${esc(voice)} <button class="lp-role" type="button" data-lp-act="role">更换角色</button></div>
          <div class="lp-tags"><span>${esc(model)}</span><span>${esc(resolution)}</span><span>${esc(voice)}</span></div>
          <div class="lp-ctl">
            <button class="lp-btn" type="button" data-lp-act="camera">${s.camera === false ? '开启画面' : '关闭画面'}</button>
            <button class="lp-btn primary" type="button" data-lp-act="call">${s.connected ? '结束通话' : '开始通话'}</button>
          </div>
        </div>
        <div class="lp-chat">
          <div class="lp-chat-head"><span>对话</span><span class="lp-count">${s.messages.length}</span></div>
          <div class="lp-msgs" data-lp-msgs>${msgHtml}</div>
          <div class="lp-tabs" role="tablist" aria-label="对话模式">
            ${LIVE_PREVIEW_TABS.map((t) => `<button type="button" role="tab" aria-selected="${s.tab === t}" class="${s.tab === t ? 'active' : ''}" data-lp-tab="${t}">${t}</button>`).join('')}
          </div>
          <div class="lp-compose">
            <textarea data-lp-text rows="2" placeholder="${s.connected ? LIVE_PREVIEW_PLACEHOLDERS[s.tab] : '开始通话后即可发送'}" ${s.connected ? '' : 'disabled'}>${esc(s.text)}</textarea>
            <button class="lp-send" type="button" data-lp-act="send" ${s.connected && s.text.trim() ? '' : 'disabled'} aria-label="发送">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 19V5M6 11l6-6 6 6"/></svg>
            </button>
          </div>
          <div class="lp-hint">${s.connected ? 'Enter 发送 · Shift+Enter 换行' : '先点「开始通话」，这里才能输入'}</div>
        </div>
      </div>
      <div class="lp-foot">按上方参数联动 · 本地模拟不消耗积分</div>
    </div>`;
  }

  function refreshLivePreview() {
    const host = $('#livePreviewHost');
    if (!host) return;
    const ep = currentEndpoint();
    if (!ep || (ep.id !== 's3-live-create' && ep.id !== 's3-component-create')) return;
    host.innerHTML = livePreviewHtml(ep);
    const msgs = $('[data-lp-msgs]', host);
    if (msgs) msgs.scrollTop = msgs.scrollHeight;
  }

  function livePreviewSend() {
    const s = livePreviewState();
    const text = (s.text || '').trim();
    if (!s.connected || !text) return;
    s.messages.push({ role: 'me', text });
    s.text = '';
    refreshLivePreview();
    setTimeout(() => {
      const cur = state.livePreview[state.endpointId];
      if (!cur || !cur.connected) return;
      cur.messages.push({ role: 'ai', text: `（本地模拟）已收到：${text.slice(0, 40)}${text.length > 40 ? '…' : ''}` });
      refreshLivePreview();
    }, 600);
  }

  /* ============================ 人设管理聚合页 ============================
     一个页面里完成人设的列表 / 创建 / 查询 / 删除，底层仍走 4 个真实接口，
     复用 proxyFetch + 响应/历史渲染，不额外消耗积分（读接口免费）。 */
  const AM_TABS = [
    { id: 'list', name: '人设列表', method: 'GET', path: '/live/v1/avatars' },
    { id: 'create', name: '创建人设', method: 'POST', path: '/live/v1/avatars' },
    { id: 'query', name: '查询人设', method: 'GET', path: '/live/v1/avatars/{id}' },
    { id: 'del', name: '删除人设', method: 'DELETE', path: '/live/v1/avatars/{id}' },
  ];

  function amState() {
    return state.avatarMgr;
  }

  function avatarManagerHtml() {
    const s = amState();
    const tabs = AM_TABS.map((t) => `
      <button class="am-tab ${s.tab === t.id ? 'active' : ''}" type="button" data-am-tab="${t.id}">
        <span class="am-tab-name">${esc(t.name)}</span>
        <span class="am-tab-m ${t.method.toLowerCase()}">${t.method}</span>
      </button>`).join('');
    let body = '';
    if (s.tab === 'list') body = amListHtml();
    else if (s.tab === 'create') body = amCreateHtml();
    else if (s.tab === 'query') body = amDetailHtml(false);
    else if (s.tab === 'del') body = amDetailHtml(true);
    return `<div class="am-page">
      <div class="am-tabs" role="tablist" aria-label="人设管理">${tabs}</div>
      <div class="am-panel">${body}</div>
      <div class="am-foot">
        <span>人设资产 90 天后自动删除；创建后 <code>status=success</code> 才能用于实时会话</span>
      </div>
    </div>`;
  }

  function amListHtml() {
    const s = amState();
    const list = s.list || [];
    const loading = s.listLoading;
    const head = `<div class="am-bar">
      <div class="am-bar-left">
        <strong>已创建的人设</strong>
        <span class="am-count">${list.length} 项</span>
      </div>
      <div class="am-bar-right">
        <label class="am-pg">页码 <input type="number" data-am-page min="0" value="${Number(s.page) || 0}" /></label>
        <label class="am-pg">每页 <input type="number" data-am-pagesz min="1" max="100" value="${Number(s.pagesz) || 10}" /></label>
        <button class="mini-btn" type="button" data-am="list">${loading ? '加载中…' : '刷新列表'}</button>
        <button class="mini-btn accent" type="button" data-am-tab="create">+ 新建人设</button>
      </div>
    </div>`;
    if (loading) return head + `<div class="am-empty">正在加载人设列表…</div>`;
    if (s.listLoaded && !list.length) {
      return head + `<div class="am-empty">
        <strong>还没有人设</strong>
        <span>点「新建人设」上传一张形象图，创建后即可在实时会话里复用它的 ID。</span>
        <button class="primary-btn sm" type="button" data-am-tab="create">去创建人设</button>
      </div>`;
    }
    if (!s.listLoaded) return head + `<div class="am-empty">点「刷新列表」加载账号下已创建的人设</div>`;
    const cards = list.map((a) => {
      const img = a.image_uri || a.image || a.cover || '';
      const status = String(a.status || '');
      const statusOk = /success|11|success/i.test(status);
      const statusText = statusOk ? '可用' : (/fail|failed|12/i.test(status) ? '失败' : '处理中');
      return `<div class="am-card">
        <div class="am-card-img">${/^(data:|https?:)/i.test(img)
          ? `<img src="${esc(img)}" alt="" onerror="this.replaceWith(document.createTextNode('…'))" />`
          : `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>`}
          <span class="am-status ${statusOk ? 'ok' : 'wait'}">${statusText}</span>
        </div>
        <div class="am-card-body">
          <div class="am-card-name" title="${esc(a.name || '')}">${esc(a.name || '未命名人设')}</div>
          <div class="am-card-id" title="${esc(a.id)}">${esc(a.id)}</div>
          <div class="am-card-acts">
            <button class="mini-btn" type="button" data-am-query="${esc(a.id)}">查询</button>
            <button class="mini-btn" type="button" data-am-copy="${esc(a.id)}" title="复制 ID">复制 ID</button>
            <button class="mini-btn danger" type="button" data-am-del="${esc(a.id)}">删除</button>
          </div>
        </div>
      </div>`;
    }).join('');
    return head + `<div class="am-grid">${cards}</div>`;
  }

  function amCreateHtml() {
    const s = amState();
    const f = s.form;
    const arr = Array.isArray(f.image_uri) ? f.image_uri : [];
    return `<div class="am-form">
      <div class="am-form-title">创建新人设 <span class="am-form-sub">上传形象图，生成一个可复用的数字人 ID</span></div>
      <div class="field full">
        <span class="field-label">形象图片 <i>*</i></span>
        <div class="img-list" data-am-imgs>
          ${arr.map((url, i) => `<div class="img-row" data-idx="${i}">
            <div class="thumb">${/^(data:|https?:)/i.test(url) ? `<img src="${esc(url)}" alt="" onerror="this.replaceWith(document.createTextNode('…'))" />` : '空'}</div>
            <input type="text" data-am-img="${i}" value="${esc(url)}" placeholder="图片 URL 或 data:image/...;base64,..." spellcheck="false" />
            <div class="img-tools">
              <button class="mini-btn" type="button" data-am-upload="${i}">本地</button>
              <button class="icon-btn sm danger" type="button" data-am-rmimg="${i}" title="移除">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6 6 18"/></svg>
              </button>
            </div>
          </div>`).join('')}
          ${arr.length ? '' : `<button class="drop-zone" type="button" data-am-pickimg>
            <svg class="dz-ico" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 16V4m0 0 4 4m-4-4-4 4"/><path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>
            <span class="dz-main">添加形象图片</span>
            <span class="dz-sub">单人全身或半身图 · PNG/JPG/WEBP · ≤50MB</span>
            <span class="dz-alt" data-am-addimg>或填 URL</span>
          </button>`}
        </div>
      </div>
      <div class="field full">
        <span class="field-label">展示名 <span class="am-optional">可留空</span></span>
        <input type="text" data-am-name value="${esc(f.name || '')}" placeholder="仅用于自己区分" maxlength="60" />
      </div>
      <div class="am-form-acts">
        <button class="primary-btn sm" type="button" data-am="create" ${s.busy ? 'disabled' : ''}>${s.busy ? '创建中…' : '创建人设'}</button>
        <span class="am-form-hint">底层：<code>POST /live/v1/avatars</code> · 创建后状态为 <code>processing</code>，稍后刷新列表确认可用</span>
      </div>
    </div>`;
  }

  function amDetailHtml(isDelete) {
    const s = amState();
    const id = s.form.id || '';
    return `<div class="am-form">
      <div class="am-form-title">${isDelete ? '删除人设' : '查询人设'} <span class="am-form-sub">${isDelete ? '删除后无法恢复，资产 ID 也不再可用于实时会话' : '按形象资产 ID 查看生成状态与详情'}</span></div>
      <div class="field full">
        <span class="field-label">形象资产 ID <i>*</i></span>
        <div class="input-with-action">
          <input type="text" data-am-id value="${esc(id)}" placeholder="从列表复制，或手动填写，如 68a1f…" spellcheck="false" />
          <button class="mini-btn" type="button" data-am-tab="list">从列表选</button>
        </div>
      </div>
      <div class="am-form-acts">
        <button class="${isDelete ? 'danger-btn' : 'primary-btn'} sm" type="button" data-am="${isDelete ? 'delete' : 'query'}" ${s.busy ? 'disabled' : ''}>${s.busy ? '处理中…' : (isDelete ? '删除人设' : '查询人设')}</button>
        <span class="am-form-hint">底层：<code>${isDelete ? 'DELETE' : 'GET'} /live/v1/avatars/{id}</code> · 响应会显示在下方结果区</span>
      </div>
    </div>`;
  }

  function refreshAvatarManager() {
    const host = $('#avatarManagerHost');
    if (host) host.innerHTML = avatarManagerHtml();
  }

  /* 复用主流程的请求/响应/历史：用真实的 avatar-asset-* 端点定义组装请求 */
  async function avatarMgrRequest(kind, params = {}) {
    const cfg = activeConfig();
    if (!cfg || !cfg.apiKey) { toast('请先配置 API Key', 'err'); openConfigDialog(); return; }
    const epId = { list: 'avatar-asset-list', create: 'avatar-asset-create', query: 'avatar-asset-get', delete: 'avatar-asset-del' }[kind];
    const ep = ENDPOINTS.find((e) => e.id === epId);
    const draft = Object.assign({}, params);
    state.drafts[epId] = draft;
    const req = buildRequest(ep, cfg);
    if (req.missing.length) { toast('请先补充：' + req.missing.join('、'), 'err'); return; }
    const s = amState();
    s.busy = true;
    refreshAvatarManager();
    const startedAt = Date.now();
    try {
      const data = await proxyFetch(req);
      const raw = data.body || '';
      let json = null;
      try { json = raw ? JSON.parse(raw) : null; } catch (e) { json = null; }
      state.response = {
        at: Date.now(), endpointId: ep.id, endpointName: ep.name, method: ep.method, path: req.path,
        status: data.status || 0, statusText: data.statusText || '',
        ok: !!data.ok && data.status >= 200 && data.status < 300,
        headers: data.headers || {}, raw, json, elapsedMs: data.elapsedMs || Date.now() - startedAt,
        error: data.error || '', request: req,
      };
      pushHistory(state.response);
      switchTab('resp');
      renderResponse();
      scrollToResult();
      if (state.response.ok) toast(`${ep.name} · 成功`, 'ok');
      else toast(describeFailure(state.response), 'err');
      return { ok: state.response.ok, json };
    } catch (e) {
      const msg = /Failed to fetch|NetworkError/i.test(String(e.message))
        ? '无法访问本地代理服务，请确认已运行 python server.py。' : String(e.message || e);
      state.response = {
        at: Date.now(), endpointId: ep.id, endpointName: ep.name, method: ep.method, path: req.path,
        status: 0, statusText: 'Proxy Error', ok: false, headers: {}, raw: '', json: null,
        elapsedMs: Date.now() - startedAt, error: msg, request: req,
      };
      switchTab('resp');
      renderResponse();
      toast('请求失败', 'err');
      return { ok: false, json: null };
    } finally {
      s.busy = false;
      refreshAvatarManager();
    }
  }

  async function amDoList() {
    const s = amState();
    s.listLoading = true;
    refreshAvatarManager();
    const r = await avatarMgrRequest('list', {
      'pager.page': s.page, 'pager.pagesz': s.pagesz,
    });
    s.listLoading = false;
    if (r && r.ok && r.json) {
      const raw = Array.isArray(r.json) ? r.json
        : (Array.isArray(r.json.avatars) ? r.json.avatars
          : (Array.isArray(r.json.data) ? r.json.data : (r.json.data && Array.isArray(r.json.data.list) ? r.json.data.list : [])));
      s.list = raw.map((a) => ({
        id: String(a.id || a.avatar_id || ''),
        name: String(a.name || a.avatar_name || ''),
        status: String(a.status || ''),
        image_uri: a.image_uri || a.image || a.cover || '',
      })).filter((a) => a.id);
      s.listLoaded = true;
    } else if (r && r.ok) { s.list = []; s.listLoaded = true; }
    refreshAvatarManager();
  }

  async function amDoCreate() {
    const s = amState();
    const arr = (Array.isArray(s.form.image_uri) ? s.form.image_uri : []).map((x) => String(x).trim()).filter(Boolean);
    if (!arr.length) { toast('请先添加形象图片', 'err'); return; }
    const r = await avatarMgrRequest('create', { image_uri: arr[0], name: s.form.name || '' });
    if (r && r.ok) {
      s.form.name = '';
      s.form.image_uri = [];
      s.tab = 'list';
      refreshAvatarManager();
      await amDoList();
    }
  }

  function amGoQuery(id) {
    const s = amState();
    s.form.id = id || '';
    s.tab = 'query';
    refreshAvatarManager();
  }

  function amGoDel(id) {
    const s = amState();
    s.form.id = id || '';
    s.tab = 'del';
    refreshAvatarManager();
  }

  async function amDoQuery() {
    const s = amState();
    const id = String(s.form.id || '').trim();
    if (!id) { toast('请填写形象资产 ID', 'err'); return; }
    await avatarMgrRequest('query', { id });
  }

  async function amDoDelete() {
    const s = amState();
    const id = String(s.form.id || '').trim();
    if (!id) { toast('请填写形象资产 ID', 'err'); return; }
    const ok = await confirmDialog('删除人设', `确定删除人设 ${id} 吗？删除后无法恢复，资产 ID 也不再可用于实时会话。`, '删除人设');
    if (!ok) return;
    const r = await avatarMgrRequest('delete', { id });
    if (r && r.ok) {
      s.form.id = '';
      s.listLoaded = false;
      refreshAvatarManager();
    }
  }

  /* 知识库使用流程条：建库和「会话里启用检索」是两步，不点开会话就等于白建库 */
  function kbFlowHtml(ep) {
    if (!/^kb-/.test(ep.id)) return '';
    const steps = [
      ['新建知识库', '拿到 <code>kb_id</code>，每账号最多 100 个库'],
      ['添加文档', '<code>file_uri</code> 填平台能下载的 URL，入库成功即可被检索'],
      ['会话开启检索', '建实时会话 → 高级参数 → 「开启知识检索」选平台知识库，填 <code>kb_id</code>'],
      ['对话自动召回', '用户提问命中库内内容时作为上下文，回答才带得上你的资料'],
    ];
    return `<div class="kb-flow">
      <div class="kb-flow-head">
        <span class="kb-flow-tag">怎么用</span>
        <span class="kb-flow-note">建库只是第一步，还得在会话里启用检索才会生效</span>
      </div>
      <div class="kb-flow-steps">
        ${steps.map(([t, d], i) => `<div class="kb-step"><span class="kb-step-n">${i + 1}</span><div><strong>${esc(t)}</strong><div>${d}</div></div></div>`).join('')}
      </div>
      <div class="kb-flow-foot">
        <span>空库也能建会话成功，只是检索不到内容；删库后引用它的会话创建会返回 404。</span>
        <button class="mini-btn" type="button" data-goto-ep="s3-live-create">去建会话 →</button>
      </div>
    </div>`;
  }

  function renderForm() {
    const ep = currentEndpoint();
    if (ep.id === 'avatar-manager') {
      $('#paramForm').innerHTML = `<div id="avatarManagerHost">${avatarManagerHtml()}</div>`;
      $('#fieldHint').textContent = '4 个人设接口已整合到一个页面';
      $('#composer').classList.add('am-mode');
      renderEndpointHead(ep);
      return;
    }
    $('#composer').classList.remove('am-mode');
    ensureDefaults(ep);
    const d = draftOf(ep.id);
    const visible = (ep.fields || []).concat([PATH_FIELD]).filter((f) => fieldVisible(f, d));
    const pathParams = ep.pathParams || [];

    const blocks = [kbFlowHtml(ep), `<div id="livePreviewHost">${livePreviewHtml(ep)}</div>`];

    if (pathParams.length) {
      blocks.push(`<div class="param-grid no-border">${pathParams.map((p) => `
        <div class="field full">
          <span class="field-label">${esc(p.label)} ${p.req ? '<i>*</i>' : ''} <code>路径参数</code></span>
          <input type="text" data-k="${p.k}" value="${esc(d[p.k] || '')}" placeholder="${esc(p.placeholder || '')}" spellcheck="false" />
        </div>`).join('')}</div>`);
    }

    const leadFs = visible.filter((f) => (f.uiOnly || f.lead) && !f.advOnly);
    const imageFs = visible.filter((f) => f.type === 'images');
    const promptF = visible.find((f) => f.type === 'textarea' && f.k === 'prompt')
      || visible.find((f) => f.type === 'textarea' && f.full);
    const gridFs = visible.filter((f) => f !== promptF && f.type !== 'images' && (!f.uiOnly || f.advOnly) && !f.lead);

    if (leadFs.length) {
      blocks.push(`<div class="param-grid no-border">${leadFs.map((f) => renderField(f, d)).join('')}</div>`);
    }
    if (imageFs.length) {
      blocks.push(`<div class="param-grid no-border">${imageFs.map((f) => renderField(f, d)).join('')}</div>`);
    }
    if (promptF) blocks.push(promptHtml(promptF, d));

    const basicFs = gridFs.filter((f) => !f.adv);
    const advFs = gridFs.filter((f) => f.adv);
    const inline = !promptF && !imageFs.length;

    if (basicFs.length) {
      blocks.push(`<div class="param-grid${inline ? ' no-border' : ''}">${basicFs.map((f) => renderField(f, d)).join('')}</div>`);
    }
    if (advFs.length) {
      const advOpen = advFs.some((f) => {
        const v = d[f.k];
        return v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length);
      });
      blocks.push(`<div class="adv-wrap">
        <button class="adv-toggle ${advOpen ? 'open' : ''}" type="button" data-adv-toggle aria-expanded="${advOpen}">
          <svg class="adv-caret" viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 5 7 7-7 7"/></svg>
          高级参数
          <span class="adv-count">${advFs.length}</span>
        </button>
        <div class="param-grid adv-grid ${advOpen ? '' : 'hidden'}">${advFs.map((f) => renderField(f, d)).join('')}</div>
      </div>`);
    }

    if (!visible.length && !pathParams.length) {
      blocks.push(`<div class="form-note">该接口没有请求参数，直接发送即可。</div>`);
    } else if (!visible.length && pathParams.length) {
      blocks.push(`<div class="form-note">
        该接口只需路径参数，无需请求体。<br />
        查询结果中的 <code>creations[].url</code> 是会过期的临时地址（主站文档标注 1 小时，数字人为 24 小时），建议及时下载保存；发起任务后也可用结果区任务卡片直接查询。
      </div>`);
    }

    $('#paramForm').innerHTML = blocks.join('');

    const counted = visible.filter((f) => !f.uiOnly && f.k !== '__path' && f.k !== '__auth');
    const total = counted.length + pathParams.length;
    const reqCount = counted.filter((f) => f.req).length + pathParams.filter((p) => p.req).length;
    $('#fieldHint').textContent = total
      ? `${total} 个参数 · ${reqCount} 个必填`
      : '该接口无需参数';
    renderEndpointHead(ep);
  }

  function renderEndpointHead(ep) {
    const badge = $('#epMethod');
    badge.textContent = ep.method;
    badge.className = 'method-badge ' + ep.method.toLowerCase();
    const override = String(draftOf(ep.id).__path || '').trim();
    const pathEl = $('#epPath');
    pathEl.textContent = override || ep.path;
    pathEl.title = override ? '已覆盖默认路径：' + ep.path : ep.path;
    pathEl.classList.toggle('is-override', !!override);
    $('#epTitle').textContent = ep.name;
    $('#epDesc').textContent = ep.desc || '';
    const ico = $('#epIcon');
    if (ico) ico.innerHTML = iconSvg(EP_ICON[ep.id] || 'video', 19);
  }

  /* ------------------------------ 请求组装 ------------------------------ */
  function buildRequest(ep, cfg) {
    const d = draftOf(ep.id);
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
    const authType = cfg ? cfg.auth || 'Token' : 'Token';
    if (cfg && cfg.apiKey && authType !== 'none') {
      headers.Authorization = (authType === 'Bearer' ? 'Bearer ' : 'Token ') + cfg.apiKey;
    }
    /* 单接口覆盖 Authorization 写法（实时接口文档有「裸 Key」和「Token」两种） */
    const authOv = String(d.__auth || '').trim();
    if (cfg && cfg.apiKey && authOv) {
      if (authOv === 'raw') headers.Authorization = cfg.apiKey;
      else if (authOv === 'bearer') headers.Authorization = 'Bearer ' + cfg.apiKey;
    }
    const missing = [];
    let path = String(d.__path || '').trim() || ep.path;

    (ep.pathParams || []).forEach((p) => {
      const raw = String(d[p.k] == null ? '' : d[p.k]).trim();
      if (!raw && p.req) missing.push(p.label || p.k);
      path = path.replace('{' + p.k + '}', encodeURIComponent(raw));
    });

    const query = [];
    const body = {};
    let hasBody = false;

    (ep.fields || []).forEach((f) => {
      if (f.uiOnly) return;
      if (!fieldVisible(f, d)) return;
      const raw = d[f.k];
      const isEmpty = raw === undefined || raw === null || raw === ''
        || (Array.isArray(raw) && raw.length === 0);
      if (isEmpty) {
        if (f.req) missing.push(f.label || f.k);
        return;
      }
      let val;
      switch (f.type) {
        case 'number': {
          const n = Number(raw);
          if (Number.isNaN(n)) { missing.push((f.label || f.k) + '（需为数字）'); return; }
          val = n;
          break;
        }
        case 'bool': {
          if (raw === 'true' || raw === true) val = true;
          else if (raw === 'false' || raw === false) val = false;
          else return;
          break;
        }
        case 'json': {
          try { val = JSON.parse(raw); } catch (e) {
            missing.push((f.label || f.k) + '（JSON 格式错误）');
            return;
          }
          break;
        }
        case 'jsonstr': {
          // 接口要求「序列化后的 JSON 字符串」，这里接受对象写法再 stringify
          try {
            const obj = JSON.parse(raw);
            val = typeof obj === 'string' ? obj : JSON.stringify(obj);
          } catch (e) {
            missing.push((f.label || f.k) + '（JSON 格式错误）');
            return;
          }
          break;
        }
        case 'images': {
          const arr = (Array.isArray(raw) ? raw : [raw]).map((s) => String(s).trim()).filter(Boolean);
          if (!arr.length) { if (f.req) missing.push(f.label || f.k); return; }
          // 数字人接口的 image 是单个字符串，视频接口是数组
          val = f.single ? arr[0] : arr;
          break;
        }
        case 'chips': {
          const arr = Array.isArray(raw) ? raw : [raw];
          if (!arr.length) { if (f.req) missing.push(f.label || f.k); return; }
          val = arr;
          break;
        }
        default:
          val = String(raw).trim();
          if (!val) { if (f.req) missing.push(f.label || f.k); return; }
      }
      if (f.in === 'query') query.push([f.k, String(val)]);
      else { setDeep(body, f.k, val); hasBody = true; }
    });

    const base = ((cfg && cfg.baseUrl) || DEFAULT_BASE).replace(/\/+$/, '');
    let url = base + path;
    if (query.length) {
      url += '?' + query.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
    }

    return {
      url,
      method: ep.method,
      headers,
      body: ep.method === 'GET' ? null : (hasBody ? body : {}),
      missing,
      base,
      path,
    };
  }

  function curlText(req) {
    const lines = [`curl --location '${req.url}' \\`, `--header 'Content-Type: application/json' \\`];
    if (req.headers.Authorization) lines.push(`--header 'Authorization: ${req.headers.Authorization}' \\`);
    if (req.method === 'GET') {
      lines[lines.length - 1] = lines[lines.length - 1].replace(/ \\$/, '');
    } else {
      lines.push(`--data '${JSON.stringify(req.body || {}, null, 2)}'`);
    }
    return lines.join('\n');
  }

  function renderRequestTab() {
    const ep = currentEndpoint();
    const cfg = activeConfig();
    const req = buildRequest(ep, cfg);
    const box = $('#reqBody');
    if (!box) return;

    const previewReq = clone(req);
    if (previewReq.headers.Authorization) {
      previewReq.headers.Authorization = previewReq.headers.Authorization.replace(/\S+$/, maskKey(cfg ? cfg.apiKey : ''));
    }

    const bodyText = req.method === 'GET' ? '（GET 请求无请求体）' : JSON.stringify(req.body || {}, null, 2);

    box.innerHTML = `
      <div class="req-head">
        <div class="req-line"><span class="method-badge ${ep.method.toLowerCase()}">${req.method}</span><code class="req-url">${esc(req.url)}</code></div>
        <button class="mini-btn" data-copy="url" type="button">复制 URL</button>
      </div>
      ${req.missing.length ? `<div class="warn-banner">还有参数未填写：${esc(req.missing.join('、'))}</div>` : ''}
      <div class="req-section">
        <div class="req-section-head"><span>Headers</span><button class="mini-btn" data-copy="headers" type="button">复制</button></div>
        <pre class="code">${esc(Object.entries(previewReq.headers).map(([k, v]) => `${k}: ${v}`).join('\n'))}</pre>
      </div>
      <div class="req-section">
        <div class="req-section-head"><span>Body</span><button class="mini-btn" data-copy="body" type="button">复制</button></div>
        <pre class="code">${highlightJson(bodyText)}</pre>
      </div>
      <div class="req-section">
        <div class="req-section-head"><span>cURL</span><button class="mini-btn" data-copy="curl" type="button">复制</button></div>
        <pre class="code">${escCode(curlText(previewReq))}</pre>
      </div>`;
  }

  /* ------------------------------ 发送请求 ------------------------------ */
  async function proxyFetch(req) {
    const res = await fetch('/api/proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: req.url,
        method: req.method,
        headers: req.headers,
        body: req.method === 'GET' ? null : req.body,
      }),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`本地代理返回 ${res.status}：${txt.slice(0, 200)}`);
    }
    return res.json();
  }

  async function sendRequest() {
    if (state.sending) return;
    const cfg = activeConfig();
    if (!cfg) {
      toast('请先新增一套 API 配置', 'err');
      openConfigDialog();
      return;
    }
    if (!cfg.apiKey) {
      toast('当前配置缺少 API Key', 'err');
      openConfigDialog(cfg.id);
      return;
    }

    const ep = currentEndpoint();
    const req = buildRequest(ep, cfg);
    if (req.missing.length) {
      toast('请先补充：' + req.missing.join('、'), 'err');
      return;
    }

    stopPoll();
    state.task = null;
    setSending(true);
    const startedAt = Date.now();

    try {
      const data = await proxyFetch(req);
      const raw = data.body || '';
      let json = null;
      try { json = raw ? JSON.parse(raw) : null; } catch (e) { json = null; }

      state.response = {
        at: Date.now(),
        endpointId: ep.id,
        endpointName: ep.name,
        method: ep.method,
        path: req.path,
        status: data.status || 0,
        statusText: data.statusText || '',
        ok: !!data.ok && data.status >= 200 && data.status < 300,
        headers: data.headers || {},
        raw,
        json,
        elapsedMs: data.elapsedMs || Date.now() - startedAt,
        error: data.error || '',
        request: req,
      };

      // 异步任务：记录 task_id 并自动轮询
      if (json && json.task_id) {
        state.task = {
          id: json.task_id,
          state: json.state || 'created',
          credits: json.credits,
          errCode: '',
          errMsg: '',
          creations: [],
          note: '',
          polling: false,
        };
        if (state.autopoll) startPoll(json.task_id, cfg);
      } else if (ep.id === 'task-detail' && json && json.id) {
        state.task = {
          id: json.id,
          state: json.state || '',
          credits: json.credits,
          errCode: json.err_code || '',
          errMsg: json.err_msg || '',
          creations: json.creations || [],
          note: '查询结果',
          polling: false,
        };
      }

      pushHistory(state.response);
      switchTab('resp');
      renderResponse();
      scrollToResult();
      if (state.response.ok) toast(`请求成功 · ${state.response.status}`, 'ok');
      else toast(describeFailure(state.response), 'err');
    } catch (e) {
      const msg = /Failed to fetch|NetworkError/i.test(String(e.message))
        ? '无法访问本地代理服务。请确认已运行 python server.py，并通过 http://127.0.0.1:8931 打开页面。'
        : String(e.message || e);
      state.response = {
        at: Date.now(),
        endpointId: ep.id,
        endpointName: ep.name,
        method: ep.method,
        path: req.path,
        status: 0,
        statusText: 'Proxy Error',
        ok: false,
        headers: {},
        raw: '',
        json: null,
        elapsedMs: Date.now() - startedAt,
        error: msg,
        request: req,
      };
      switchTab('resp');
      renderResponse();
      scrollToResult();
      toast('请求失败', 'err');
    } finally {
      setSending(false);
    }
  }

  function describeFailure(res) {
    if (res.error) return res.error;
    if (res.status === 0) return '请求未发出';
    const code = res.json && (res.json.code || res.json.err_code || res.json.error_code);
    const hint = code && ERROR_HINTS[code];
    if (code) return `${res.status} · ${code}${hint ? '（' + hint + '）' : ''}`;
    return `请求失败 · HTTP ${res.status}`;
  }

  function setSending(v) {
    state.sending = v;
    const btn = $('#sendBtn');
    btn.disabled = v;
    btn.classList.toggle('btn-loading', v);
    const label = btn.querySelector('.send-label');
    if (label) label.textContent = v ? '请求中' : '发送';
  }

  function scrollToResult() {
    const card = document.querySelector('.result-card');
    if (!card) return;
    const rect = card.getBoundingClientRect();
    if (rect.top > window.innerHeight - 140) {
      card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /* ------------------------------ 结果渲染 ------------------------------ */
  function highlightJson(text) {
    const safe = escCode(text);
    return safe.replace(
      /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g,
      (m) => {
        let cls = 'n';
        if (/^"/.test(m)) cls = /:$/.test(m) ? 'k' : 's';
        else if (/^(true|false|null)$/.test(m)) cls = 'b';
        return `<span class="${cls}">${m}</span>`;
      }
    );
  }

  function statusBar(res) {
    const codeCls = res.status === 0 ? 'net' : res.ok ? 'ok' : 'err';
    const label = res.status === 0 ? 'NETWORK' : `${res.status} ${res.statusText || ''}`.trim();
    const bytes = new Blob([res.raw || '']).size;
    return `<div class="status-bar">
      <span class="status-pill ${codeCls}">${esc(label)}</span>
      <span class="meta-item">${res.elapsedMs} ms</span>
      <span class="meta-item">${bytes} B</span>
      <span class="meta-item">${esc(res.endpointName || '')}</span>
      <span class="meta-item">${fmtTime(res.at)}</span>
    </div>`;
  }

  function mediaKind(url) {
    const u = String(url).split('?')[0].toLowerCase();
    if (/\.(mp4|webm|mov|m3u8)$/.test(u)) return 'video';
    if (/\.(png|jpe?g|webp|gif|bmp)$/.test(u)) return 'image';
    if (/\.(mp3|wav|m4a|aac|ogg|flac)$/.test(u)) return 'audio';
    return 'link';
  }

  function mediaItems(json, endpointId) {
    if (!json || typeof json !== 'object') return [];
    const fallback = endpointId === 'reference2image'
      ? 'image'
      : (endpointId === 'text2audio' || endpointId === 'timing2audio' ? 'audio' : 'video');
    const items = [];
    if (Array.isArray(json.creations)) {
      json.creations.forEach((c) => {
        if (!c || !c.url) return;
        const kind = mediaKind(c.url);
        const type = kind === 'link' ? fallback : kind;
        items.push({ type, url: c.url, cover: c.cover_url, id: c.id, watermark: c.watermarked_url });
      });
    }
    if (!items.length && typeof json.url === 'string' && /^https?:/.test(json.url)) {
      const kind = mediaKind(json.url);
      items.push({ type: kind === 'link' ? fallback : kind, url: json.url, cover: json.cover_url, id: json.id });
    }
    return items;
  }

  function mediaSection(json, endpointId) {
    const items = mediaItems(json, endpointId);
    if (!items.length) return '';

    return `<div class="media-grid">${items.map((it) => {
      if (it.type === 'image') {
        return `<div class="media-item"><img src="${esc(it.url)}" alt="生成结果" loading="lazy" /></div>`;
      }
      if (it.type === 'audio') {
        return `<div class="media-item"><audio controls src="${esc(it.url)}"></audio></div>`;
      }
      return `<div class="media-item"><video controls preload="metadata" ${it.cover ? `poster="${esc(it.cover)}"` : ''} src="${esc(it.url)}"></video></div>`;
    }).join('')}</div>
    <div class="media-actions">
      <button class="save-asset-btn" data-act="save-assets" type="button">
        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M12 4v10m0 0 3.6-3.6M12 14l-3.6-3.6"/><path d="M4.5 16.5v2A2.5 2.5 0 0 0 7 21h10a2.5 2.5 0 0 0 2.5-2.5v-2"/></svg>
        存为资产
      </button>
      <label class="autosave-tip">
        <input type="checkbox" data-autosave ${autoSaveOn() ? 'checked' : ''} />
        任务完成后自动存
      </label>
      <span class="field-hint">存到本机 data/assets，链接过期也能继续查看</span>
    </div>
    <div class="media-links">
      ${items.map((it, i) => `<div><a href="${esc(it.url)}" target="_blank" rel="noopener">结果 ${i + 1} · 打开原始链接</a>${it.cover ? ` · <a href="${esc(it.cover)}" target="_blank" rel="noopener">封面</a>` : ''}${it.watermark ? ` · <a href="${esc(it.watermark)}" target="_blank" rel="noopener">带水印版</a>` : ''}</div>`).join('')}
      <div class="field-hint" style="margin-top:4px">结果链接是临时地址（主站文档标注 1 小时），请及时下载保存。</div>
    </div>`;
  }

  function taskCardHtml() {
    const t = state.task;
    if (!t) return '';
    const st = t.state || 'created';
    const stLabel = {
      created: '已创建', queueing: '排队中', processing: '处理中', success: '已完成', failed: '失败',
    }[st] || st;
    return `<div class="task-card" id="taskCard">
      <div class="task-top">
        <span class="task-title">异步任务</span>
        <span class="state-pill state-${esc(st)}" id="taskState">${esc(stLabel)}</span>
        <span class="task-id" title="${esc(t.id)}">${esc(t.id)}</span>
      </div>
      <div class="task-sub">
        ${t.credits !== undefined && t.credits !== null ? `<span>消耗积分：${esc(t.credits)}</span>` : ''}
        ${t.errCode ? `<span>错误码：${esc(t.errCode)}${ERROR_HINTS[t.errCode] ? ' · ' + esc(ERROR_HINTS[t.errCode]) : ''}</span>` : ''}
        ${t.errMsg ? `<span>${esc(t.errMsg)}</span>` : ''}
        <span id="taskNote">${esc(t.note || '')}</span>
      </div>
      <div class="task-actions">
        ${t.polling
          ? `<button class="mini-btn" type="button" data-task="stop">停止轮询</button>`
          : `<button class="mini-btn" type="button" data-task="poll">开始轮询</button>`}
        <button class="mini-btn" type="button" data-task="query">查看任务详情</button>
        <button class="mini-btn" type="button" data-task="cancel">取消任务</button>
      </div>
      <div id="taskMedia">${mediaSection({ creations: t.creations }, state.response && state.response.endpointId)}</div>
    </div>`;
  }

  /* 积分卡片：把 /ent/v2/credits 的返回摊平成余额 + 资源包 */
  const CREDIT_TYPE = { test: '测试资源包', metered: '积分资源包', concurrent: '并发资源包' };

  function daysLeft(s) {
    if (!s) return null;
    const t = Date.parse(String(s).replace(' ', 'T'));
    if (Number.isNaN(t)) return null;
    return Math.ceil((t - Date.now()) / 86400000);
  }

  function creditsCardHtml() {
    const res = state.response;
    if (!res || res.endpointId !== 'credits' || !res.json || !res.ok) return '';
    const j = res.json;
    // 文档 schema 写 remaining_credits，示例里叫 remains，两种都兜住
    const remains = Array.isArray(j.remaining_credits) ? j.remaining_credits
      : (Array.isArray(j.remains) ? j.remains : null);
    const pkgs = Array.isArray(j.packages) ? j.packages : null;
    if (!remains && !pkgs) return '';

    const total = (remains || []).reduce((s, r) => s + (Number(r.credit_remain) || 0), 0);
    const rows = (remains || []).map((r) => {
      const conc = r.concurrency_limit !== undefined
        ? `并发 ${esc(String(r.current_concurrency ?? 0))}/${esc(String(r.concurrency_limit))}`
        : '';
      const queue = Number(r.queue_count) > 0 ? `<span class="credit-warn">排队 ${esc(String(r.queue_count))}</span>` : '';
      return `<div class="credit-row">
        <span class="credit-type">${esc(CREDIT_TYPE[r.type] || r.type || '资源包')}</span>
        <span class="credit-num">${esc(String(r.credit_remain ?? 0))}</span>
        <span class="credit-meta">${conc}${queue}</span>
      </div>`;
    }).join('');

    const pkgRows = (pkgs || []).map((p) => {
      const d = daysLeft(p.valid_to);
      const dTxt = d === null ? esc(String(p.valid_to || '—'))
        : (d < 0 ? '<span class="credit-warn">已过期</span>'
          : (d <= 7 ? `<span class="credit-warn">${d} 天后到期</span>` : `${d} 天后到期`));
      const pct = Number(p.credit_amount) > 0
        ? Math.max(0, Math.min(100, Math.round((Number(p.credit_remain) / Number(p.credit_amount)) * 100))) : 0;
      return `<tr>
        <td class="pkg-name" title="${esc(p.name || p.id || '')}">${esc(p.name || p.id || '—')}</td>
        <td>${esc(CREDIT_TYPE[p.type] || p.type || '—')}</td>
        <td class="pkg-num">${esc(String(p.credit_remain ?? 0))}<span class="pkg-total"> / ${esc(String(p.credit_amount ?? 0))}</span></td>
        <td class="pkg-bar"><span class="pkg-bar-in" style="width:${pct}%"></span></td>
        <td class="pkg-date">${dTxt}</td>
      </tr>`;
    }).join('');

    return `<div class="task-card credits-card">
      <div class="task-top">
        <span class="task-title">账户积分</span>
        <span class="credit-total">${esc(total.toLocaleString())}</span>
        <span class="task-id">可用积分合计</span>
      </div>
      <div class="credit-rows">${rows || '<div class="credit-row"><span class="credit-meta">未返回余额分组</span></div>'}</div>
      ${pkgs && pkgs.length ? `<details class="credits-detail" ${pkgs.length <= 4 ? 'open' : ''}>
        <summary>资源包明细（${pkgs.length}）</summary>
        <div class="pkg-scroll"><table class="pkg-table">
          <thead><tr><th>名称</th><th>类型</th><th>余量</th><th>余量占比</th><th>有效期</th></tr></thead>
          <tbody>${pkgRows}</tbody>
        </table></div>
      </details>` : `<div class="field-hint" style="margin-top:7px">未返回资源包详情：把「展示资源包详情」设为 true 再查一次。</div>`}
      <div class="field-hint" style="margin-top:7px">这里只有余额与包余量，官方没有「消费流水」接口；单笔消耗看「查询任务」返回的 credits 字段。</div>
    </div>`;
  }

  /* 实时会话卡片：创建会话后最容易卡在「拿到 live.id 却不知道怎么连 WS」 */
  const LIVE_KIND = { 's3-live-create': 'avatar', 's3-component-create': 'component', 's3-live-get': 'avatar', 's3-stream-create': 'editing' };

  function liveCardHtml() {
    const res = state.response;
    if (!res || !res.ok || !res.json) return '';
    const kind = LIVE_KIND[res.endpointId];
    if (!kind) return '';
    const j = res.json;
    const live = j.live || {};
    if (!live.id) return '';
    const component = kind === 'component';

    const cfg = activeConfig();
    const host = ((cfg && cfg.baseUrl) || DEFAULT_BASE).replace(/^https?:\/\//, '').replace(/\/+$/, '');
    const secret = j.client_secret || '';
    const conn = 'app-conn-1';
    const qs = (o) => Object.keys(o).map((k) => `${k}=${encodeURIComponent(o[k])}`).join('&');
    const ws = component
      ? `wss://${host}/live/v1/external-lives/${live.id}/stream?${qs({ conn_id: conn, client_secret: secret })}`
      : kind === 'editing'
        ? `wss://${host}/live/s_editing/realtime/${live.id}/stream?${qs({ conn_id: conn, client_secret: secret })}`
        : `wss://${host}/live/ws/live/connect?${qs({ live_id: live.id, conn_id: conn, client_secret: secret })}`;

    const rtc = j.rtc || j.managed_rtc || j.customer_rtc || {};
    const init = JSON.stringify({ type: 1, live_id: String(live.id), conn_id: conn, seq_id: 1, payload: { conn_init: { version: 1 } } }, null, 2);
    const hang = JSON.stringify({
      type: 5, live_id: String(live.id), conn_id: conn, seq_id: 12,
      payload: component ? { hangup: { hangup_reason: 'client_hangup' } } : {},
    }, null, 2);

    const rows = [
      ['模型 / 模式', [live.model, live.call_mode, live.resolution].filter(Boolean).join(' · ')],
      ['RTC', rtc.provider ? `${rtc.provider}${rtc.channel_id ? ' · 频道 ' + rtc.channel_id : ''}${rtc.token_expire_at ? ' · token 到期 ' + rtc.token_expire_at : ''}` : '未返回（可能用了自有房间）'],
      ['计费', (Number(live.billed_seconds) > 0 || live.status === 'ended')
        ? `${live.billed_seconds || 0} 秒 · ${live.credits_cost || 0} 积分`
        : ''],
      ['结束原因', live.close_reason || ''],
      ['排查 ID', live.trace_id || ''],
      ['client_secret', secret ? secret.slice(0, 6) + '…' + secret.slice(-4) : '未返回，无法建 WS'],
    ].filter(([, v]) => v);

    const step = component
      ? '初始化成功后，把你的 TTS 结果转成 <code>PCM s16le / 24kHz / mono</code> 裸二进制帧（20ms=960B）通过 WS 发送，同时发 <code>type=10 text_msg</code> 回复文本；RTC 只用来接收数字人画面。挂断后查 <code>status=ended</code>。'
      : kind === 'editing'
        ? '初始化成功后，用 <code>rtc</code> 推原始视频、订阅 <code>render_uid</code> 的画面；改效果发 <code>type=19</code>，结果看 <code>type=104</code>（source=editing）。'
        : '初始化成功后，用 <code>rtc</code> 凭证入会发麦克风、订阅数字人；文本对话用 <code>type=99 text_msg</code>，指定播报 <code>type=100</code>，打断 <code>type=7</code>。别把 <code>client_secret</code> 当成 <code>rtc.token</code>。';

    return `<div class="task-card live-card">
      <div class="task-top">
        <span class="task-title">${component ? '组件版会话' : kind === 'editing' ? '编辑会话' : '实时会话'}</span>
        <span class="state-pill ${live.status === 'on_live' ? 'state-success' : (live.status === 'ended' ? '' : 'state-processing')}">${esc(live.status || 'waiting')}</span>
        <span class="task-id">live.id ${esc(live.id)}</span>
        <button class="mini-btn" type="button" data-live-act="copy-id">复制 ID</button>
      </div>
      <div class="lv-rows">${rows.map(([k, v]) => `<div class="lv-row"><span class="lv-k">${esc(k)}</span><span class="lv-v">${esc(String(v))}</span></div>`).join('')}</div>
      <div class="lv-actions">
        <button class="mini-btn" type="button" data-live-act="query-live">查会话与账单</button>
        ${secret ? `<button class="mini-btn" type="button" data-live-act="copy-ws" data-ws="${esc(ws)}">复制 WS 连接地址</button>` : ''}
        <span class="field-hint">浏览器端用 client_secret 建 WS；服务端可用 Authorization 头代替</span>
      </div>
      <div class="req-section">
        <div class="req-section-head"><span>第一步 · 初始化 conn_init</span><button class="mini-btn" type="button" data-live-act="copy-init" data-init="${esc(init)}">复制</button></div>
        <pre class="code">${escCode(init)}</pre>
      </div>
      <div class="req-section">
        <div class="req-section-head"><span>结束时 · call_hangup</span><button class="mini-btn" type="button" data-live-act="copy-hangup" data-hangup="${esc(hang)}">复制</button></div>
        <pre class="code">${escCode(hang)}</pre>
      </div>
      <div class="field-hint lv-step">${step}</div>
    </div>`;
  }

  function renderResponse() {
    const box = $('#respBody');
    const res = state.response;
    if (!res) {
      box.innerHTML = `<div class="empty-state">
        <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M4 6h16M4 12h10M4 18h7"/><circle cx="18" cy="16" r="3"/></svg>
        <strong>还没有请求结果</strong>
        <span>选择左侧接口，填写参数后点击「发送请求」</span>
      </div>`;
      return;
    }

    const code = res.json && (res.json.code || res.json.err_code || res.json.error_code);
    const msg = res.json && (res.json.message || res.json.msg || res.json.err_msg || res.json.error);
    let html = statusBar(res);
    if (res.error) html += `<div class="err-banner">${esc(res.error)}</div>`;
    if (code || (msg && !res.ok)) {
      html += `<div class="err-banner">
        ${code ? `<strong>${esc(code)}</strong>` : ''}${code && msg ? ' · ' : ''}${msg ? esc(typeof msg === 'string' ? msg : JSON.stringify(msg)) : ''}
        ${code && ERROR_HINTS[code] ? `<div style="margin-top:3px;opacity:.85">${esc(ERROR_HINTS[code])}</div>` : ''}
      </div>`;
    }
    if (!res.ok && res.status > 0 && !code && !msg) {
      html += `<div class="warn-banner">HTTP ${res.status} ${esc(res.statusText || '')}：请检查 API Key、请求参数或接口权限。</div>`;
    }

    html += taskCardHtml();
    html += creditsCardHtml();
    html += liveCardHtml();
    if (res.json) html += mediaSection(res.json, res.endpointId);

    const bodyText = res.raw
      ? (res.json ? JSON.stringify(res.json, null, 2) : res.raw)
      : '（响应体为空）';
    html += `<pre class="code">${res.json ? highlightJson(bodyText) : escCode(bodyText)}</pre>`;
    html += `<details class="headers"><summary>响应头（${Object.keys(res.headers || {}).length}）</summary><pre class="code">${escCode(Object.entries(res.headers || {}).map(([k, v]) => `${k}: ${v}`).join('\n'))}</pre></details>`;

    box.innerHTML = html;
  }

  function updateTaskCard() {
    const el = $('#taskCard');
    if (!el) return;
    const t = state.task;
    if (!t) { el.remove(); return; }
    const holder = document.createElement('div');
    holder.innerHTML = taskCardHtml();
    el.replaceWith(holder.firstElementChild);
  }

  /* ------------------------------ 轮询 ------------------------------ */
  function stopPoll() {
    if (poll.timer) clearInterval(poll.timer);
    poll.timer = null;
    poll.running = false;
    if (state.task) state.task.polling = false;
    const btn = $('[data-task="poll"]');
    if (btn) btn.textContent = '开始轮询';
    const stopBtn = $('[data-task="stop"]');
    if (stopBtn) {
      stopBtn.textContent = '开始轮询';
      stopBtn.dataset.task = 'poll';
    }
  }

  function startPoll(taskId, cfg) {
    stopPoll();
    poll.id = taskId;
    poll.count = 0;
    poll.running = true;
    if (state.task) state.task.polling = true;
    updateTaskCard();

    const tick = async () => {
      if (!poll.running || poll.id !== taskId) return;
      poll.count += 1;
      if (poll.count > POLL_MAX) {
        stopPoll();
        if (state.task) {
          state.task.note = '轮询已停止（超过 90 次），可手动继续';
          updateTaskCard();
        }
        return;
      }
      const base = ((cfg && cfg.baseUrl) || DEFAULT_BASE).replace(/\/+$/, '');
      const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
      const authType = cfg ? cfg.auth || 'Token' : 'Token';
      if (cfg && cfg.apiKey && authType !== 'none') {
        headers.Authorization = (authType === 'Bearer' ? 'Bearer ' : 'Token ') + cfg.apiKey;
      }
      try {
        const data = await proxyFetch({
          url: `${base}/ent/v2/tasks/${encodeURIComponent(taskId)}/creations`,
          method: 'GET',
          headers,
        });
        let json = null;
        try { json = data.body ? JSON.parse(data.body) : null; } catch (e) { json = null; }
        if (!json) {
          if (state.task) { state.task.note = `查询失败：${data.status} ${data.statusText || ''}`; updateTaskCard(); }
          return;
        }
        state.task = {
          id: json.id || taskId,
          state: json.state || 'processing',
          credits: json.credits,
          errCode: json.err_code || '',
          errMsg: json.err_msg || '',
          creations: json.creations || [],
          note: `已轮询 ${poll.count} 次 · 每 ${POLL_INTERVAL / 1000}s`,
          polling: poll.running,
        };
        updateTaskCard();
        if (json.state === 'success' || json.state === 'failed') {
          stopPoll();
          if (state.task) {
            state.task.polling = false;
            state.task.note = json.state === 'success' ? '生成完成，链接会过期，请及时下载' : '生成失败';
            if (json.err_code) state.task.errCode = json.err_code;
          }
          updateTaskCard();
          if (json.state === 'success') {
            toast('视频生成完成', 'ok');
            autoSaveTask();
          } else toast('任务失败：' + (json.err_code || '未知错误'), 'err');
        }
      } catch (e) {
        if (state.task) {
          state.task.note = '轮询出错：' + e.message;
          updateTaskCard();
        }
      }
    };

    tick();
    poll.timer = setInterval(tick, POLL_INTERVAL);
  }

  async function queryTask(taskId, openTab) {
    const cfg = activeConfig();
    if (!cfg) { toast('请先选择 API 配置', 'err'); return; }
    const base = (cfg.baseUrl || DEFAULT_BASE).replace(/\/+$/, '');
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
    const authType = cfg.auth || 'Token';
    if (cfg.apiKey && authType !== 'none') {
      headers.Authorization = (authType === 'Bearer' ? 'Bearer ' : 'Token ') + cfg.apiKey;
    }
    try {
      const data = await proxyFetch({
        url: `${base}/ent/v2/tasks/${encodeURIComponent(taskId)}/creations`,
        method: 'GET',
        headers,
      });
      let json = null;
      try { json = data.body ? JSON.parse(data.body) : null; } catch (e) { json = null; }
      state.response = {
        at: Date.now(),
        endpointId: 'task-detail',
        endpointName: '查询任务',
        method: 'GET',
        path: '/ent/v2/tasks/{id}/creations',
        status: data.status || 0,
        statusText: data.statusText || '',
        ok: !!data.ok,
        headers: data.headers || {},
        raw: data.body || '',
        json,
        elapsedMs: data.elapsedMs || 0,
        error: data.error || '',
        request: { url: `${base}/ent/v2/tasks/${taskId}/creations`, method: 'GET', headers, body: null },
      };
      if (json) {
        state.task = {
          id: json.id || taskId,
          state: json.state || '',
          credits: json.credits,
          errCode: json.err_code || '',
          errMsg: json.err_msg || '',
          creations: json.creations || [],
          note: '查询结果',
          polling: false,
        };
      }
      if (openTab !== false) switchTab('resp');
      renderResponse();
    } catch (e) {
      toast('查询失败：' + e.message, 'err');
    }
  }

  /* ------------------------------ 历史 ------------------------------ */
  function sanitizeForStore(obj) {
    try {
      const s = JSON.stringify(obj, (key, value) => {
        if (typeof value === 'string' && value.length > 2000) return '[长内容已省略]';
        return value;
      });
      return JSON.parse(s);
    } catch (e) {
      return null;
    }
  }

  function pushHistory(res) {
    const item = sanitizeForStore({
      at: res.at,
      endpointId: res.endpointId,
      name: res.endpointName,
      method: res.method,
      path: res.path,
      status: res.status,
      ok: res.ok,
      elapsedMs: res.elapsedMs,
      response: {
        status: res.status,
        statusText: res.statusText,
        ok: res.ok,
        headers: res.headers,
        raw: res.raw,
        error: res.error,
        elapsedMs: res.elapsedMs,
        at: res.at,
        endpointName: res.endpointName,
        method: res.method,
        path: res.path,
      },
      request: {
        url: res.request.url,
        method: res.request.method,
        headers: res.request.headers,
        body: res.request.body,
      },
    });
    if (!item) return;
    state.history.unshift(item);
    state.history = state.history.slice(0, 30);
    write(STORE.history, state.history);
    renderHistory();
  }

  function renderHistory() {
    const box = $('#historyBody');
    if (!state.history.length) {
      box.innerHTML = `<div class="history-empty">暂无历史记录，发送请求后会出现在这里。</div>`;
      return;
    }
    box.innerHTML = `<div class="history-list">
      ${state.history.map((h, i) => `
        <div class="history-item" data-h="${i}">
          <span class="h-code ${h.ok ? 'ok' : 'err'}">${h.status || 'ERR'}</span>
          <span class="h-name">${esc(h.name)}</span>
          <span class="h-time">${h.elapsedMs}ms</span>
          <span class="h-time">${fmtTime(h.at)}</span>
        </div>`).join('')}
    </div>
    <div style="margin-top:10px"><button class="mini-btn" type="button" id="clearHistory">清空历史</button></div>`;
  }

  /* ------------------------------ Tab ------------------------------ */
  function switchTab(tab) {
    state.tab = tab;
    $$('#respTabs .tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    $('#respBody').classList.toggle('hidden', tab !== 'resp');
    $('#reqBody').classList.toggle('hidden', tab !== 'req');
    $('#historyBody').classList.toggle('hidden', tab !== 'history');
    if (tab === 'req') renderRequestTab();
    if (tab === 'history') renderHistory();
  }

  /* ------------------------------ 事件绑定 ------------------------------ */
  function bindEvents() {
    // 配置
    $('#settingsBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      toggleSettings();
    });
    $('#addConfigBtn').addEventListener('click', () => openConfigDialog(null));
    document.addEventListener('click', (e) => {
      // 弹窗内的点击不算「点空白处」，否则编辑配置时面板会被关掉
      if (e.target.closest('.settings-wrap') || e.target.closest('.modal')) return;
      toggleSettings(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('#configDialog').open) toggleSettings(false);
    });
    $('#configList').addEventListener('click', (e) => {
      const item = e.target.closest('.config-item');
      if (!item) return;
      const id = item.dataset.id;
      const btn = e.target.closest('button[data-act]');
      if (btn) {
        e.stopPropagation();
        if (btn.dataset.act === 'edit') openConfigDialog(id);
        if (btn.dataset.act === 'delete') deleteConfig(id);
        return;
      }
      setActiveConfig(id);
    });
    $('#toggleKeyBtn').addEventListener('click', () => {
      const input = $('#cfgKey');
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      $('#toggleKeyBtn').textContent = show ? '隐藏' : '显示';
    });
    $('#cfgSaveBtn').addEventListener('click', saveConfigFromDialog);
    $('#configForm').addEventListener('submit', (e) => e.preventDefault());
    $('#configCloseBtn') && $('#configCloseBtn').addEventListener('click', () => $('#configDialog').close());
    $('#cfgCancelBtn') && $('#cfgCancelBtn').addEventListener('click', () => $('#configDialog').close());

    // 接口切换
    $('#endpointNav').addEventListener('click', (e) => {
      const secHead = e.target.closest('[data-sec-toggle]');
      if (secHead) {
        toggleNavSection(secHead.dataset.secToggle);
        return;
      }
      const btn = e.target.closest('.nav-item');
      if (!btn) return;
      stopPoll();
      state.task = null;
      state.endpointId = btn.dataset.ep;
      localStorage.setItem(STORE.endpoint, state.endpointId);
      renderEndpointNav();
      renderForm();
      renderRequestTab();
      renderResponse();
      setSideDrawer(false); // 手机端选完就收起抽屉
      const mainEl = document.querySelector('.main');
      if (mainEl) mainEl.scrollTop = 0; // 换接口后回到卡片顶部
      if (state.endpointId === 's3-live-create' || state.endpointId === 's3-component-create') loadAvatarOptions();
    });

    // 移动端抽屉
    $('#menuBtn').addEventListener('click', () => {
      setSideDrawer(!$('#sidebar').classList.contains('open'));
    });
    $('#sideCloseBtn').addEventListener('click', () => setSideDrawer(false));
    $('#sideScrim').addEventListener('click', () => setSideDrawer(false));
    window.matchMedia('(max-width: 760px)').addEventListener('change', (ev) => {
      if (!ev.matches) setSideDrawer(false);
    });

    /* ---------------- 资产库 ---------------- */
    $('#assetsBtn').addEventListener('click', openAssets);
    $('#assetCloseBtn').addEventListener('click', closeAssets);
    $('#assetRefreshBtn').addEventListener('click', () => loadAssets());

    $('#assetImportBtn').addEventListener('click', openImportDialog);
    $('#assetEmptyImport').addEventListener('click', () => {
      if (assetState.items.length) resetAssetFilter();
      else openImportDialog();
    });

    $('#assetTypeSeg').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-type]');
      if (!btn) return;
      assetState.type = btn.dataset.type;
      $$('#assetTypeSeg button').forEach((b) => b.classList.toggle('on', b === btn));
      renderAssets();
    });

    let searchTimer = null;
    $('#assetSearch').addEventListener('input', (e) => {
      const val = e.target.value;
      if (searchTimer) clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        assetState.q = val;
        renderAssets();
      }, 160);
    });
    $('#assetSource').addEventListener('change', (e) => {
      assetState.source = e.target.value;
      renderAssets();
    });
    $('#assetTag').addEventListener('change', (e) => {
      assetState.tag = e.target.value;
      renderAssets();
    });
    $('#assetSort').addEventListener('change', (e) => {
      assetState.sort = e.target.value;
      renderAssets();
    });

    $('#assetGrid').addEventListener('click', (e) => {
      const card = e.target.closest('.asset-card');
      if (!card) return;
      const id = card.dataset.id;
      const act = e.target.closest('[data-act]');
      const kind = act ? act.dataset.act : '';
      if (kind === 'pick') { togglePick(id); return; }
      if (kind === 'fav') {
        const it = assetState.items.find((x) => x.id === id);
        if (!it) return;
        patchAsset(id, { favorite: !it.favorite }).then((updated) => {
          if (!updated) return;
          card.querySelector('.asset-fav-btn').classList.toggle('on', !!updated.favorite);
          renderAssetCounts();
          if (assetState.type === 'fav') renderAssets();
        });
        return;
      }
      openViewer(id);
    });

    $('#assetSelBar').addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-sel]');
      if (!btn) return;
      const ids = Array.from(assetState.selected);
      if (!ids.length) return;
      const act = btn.dataset.sel;
      if (act === 'clear') {
        assetState.selected.clear();
        renderAssets();
        return;
      }
      if (act === 'fav') {
        for (const id of ids) await patchAsset(id, { favorite: true });
        toast(`已收藏 ${ids.length} 个资产`, 'ok');
        renderAssets();
        return;
      }
      if (act === 'tag') {
        const raw = window.prompt('给选中的 ' + ids.length + ' 个资产加标签（多个用逗号分隔）', '');
        if (raw === null) return;
        const add = raw.split(/[,，]/).map((s) => s.trim()).filter(Boolean);
        if (!add.length) return;
        for (const id of ids) {
          const it = assetState.items.find((x) => x.id === id);
          if (!it) continue;
          const tags = Array.from(new Set((it.tags || []).concat(add))).slice(0, 12);
          await patchAsset(id, { tags });
        }
        renderAssetFilters();
        renderAssets();
        toast('标签已更新', 'ok');
        return;
      }
      if (act === 'download') {
        for (const id of ids) {
          const it = assetState.items.find((x) => x.id === id);
          if (it) downloadAsset(it);
          await new Promise((r) => setTimeout(r, 350));
        }
        return;
      }
      if (act === 'del') {
        const ok = await confirmDialog('删除资产', `确定删除选中的 ${ids.length} 个资产吗？本机文件会一起删除，无法恢复。`);
        if (ok) await deleteAssetIds(ids);
      }
    });

    // 详情
    $('#avCloseBtn').addEventListener('click', closeViewer);
    $('#assetViewer').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) closeViewer();
    });
    $('#avName').addEventListener('input', (e) => {
      const id = assetState.viewerId;
      if (!id) return;
      const val = e.target.value;
      if (assetState.metaTimer) clearTimeout(assetState.metaTimer);
      assetState.metaTimer = setTimeout(async () => {
        const updated = await patchAsset(id, { name: val });
        if (updated) {
          renderAssets();
          const card = document.querySelector(`.asset-card[data-id="${id}"] .asset-name`);
          if (card) {
            card.textContent = assetTitle(updated);
            card.classList.toggle('empty', !updated.name);
          }
        }
      }, 500);
    });
    $('#avTags').addEventListener('click', async (e) => {
      const del = e.target.closest('[data-tag-del]');
      if (del) {
        const it = currentViewer();
        if (!it) return;
        const tags = (it.tags || []).filter((t) => t !== del.dataset.tagDel);
        const updated = await patchAsset(it.id, { tags });
        if (updated) { renderViewerSide(updated); renderAssets(); renderAssetFilters(); }
        return;
      }
      if (e.target.closest('#avTagAdd')) addTagInline();
    });
    $('#avFavBtn').addEventListener('click', async (e) => {
      const it = currentViewer();
      if (!it) return;
      const updated = await patchAsset(it.id, { favorite: !it.favorite });
      if (updated) { renderViewerSide(updated); renderAssets(); renderAssetCounts(); }
    });
    $('#avDownloadBtn').addEventListener('click', () => {
      const it = currentViewer();
      if (it) downloadAsset(it);
    });
    $('#avDeleteBtn').addEventListener('click', async () => {
      const it = currentViewer();
      if (!it) return;
      const ok = await confirmDialog('删除资产', `确定删除「${assetTitle(it)}」吗？本机文件会一起删除。`);
      if (ok) await deleteAssetIds([it.id]);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!$('#assetViewer').hidden) { closeViewer(); return; }
      if (!$('#assetOverlay').hidden) closeAssets();
    });

    // 响应区的「存为资产」
    $('#respBody').addEventListener('click', (e) => {
      const live = e.target.closest('[data-live-act]');
      if (live) {
        const kind = live.dataset.liveAct;
        if (kind === 'query-live') {
          const id = (state.response && state.response.json && state.response.json.live || {}).id;
          if (!id) return;
          draftOf('s3-live-get').live_id = String(id);
          gotoEndpoint('s3-live-get');
          scheduleDraftSave();
          toast('已带入 live_id，可查状态与账单', 'ok');
          return;
        }
        const text = kind === 'copy-ws' ? live.dataset.ws
          : kind === 'copy-init' ? live.dataset.init
          : kind === 'copy-hangup' ? live.dataset.hangup
          : (state.response && state.response.json && state.response.json.live || {}).id;
        if (!text) return;
        copyText(text).then((ok) => toast(ok ? '已复制' : '复制失败，请手动选中', ok ? 'ok' : 'err'));
        return;
      }
      const btn = e.target.closest('[data-act="save-assets"]');
      if (btn) saveCurrentToAssets(btn);
    });
    $('#respBody').addEventListener('change', (e) => {
      if (!e.target.matches('[data-autosave]')) return;
      localStorage.setItem(AUTOSAVE_KEY, e.target.checked ? '1' : '0');
      toast(e.target.checked ? '任务完成后会自动存入资产库' : '已关闭自动保存', 'ok');
    });

    // 导入弹窗
    $('#importCloseBtn').addEventListener('click', () => $('#importDialog').close());
    $('#importCancelBtn').addEventListener('click', () => $('#importDialog').close());
    $('#importOkBtn').addEventListener('click', doImportUrls);
    $('#importForm').addEventListener('submit', (e) => e.preventDefault());

    // 表单输入
    const form = $('#paramForm');
    form.addEventListener('input', (e) => {
      const el = e.target;
      if (currentEndpoint().id === 'avatar-manager') {
        const s = amState();
        if ('amPage' in el.dataset) { s.page = el.value; return; }
        if ('amPagesz' in el.dataset) { s.pagesz = el.value; return; }
        if ('amName' in el.dataset) { s.form.name = el.value; return; }
        if ('amId' in el.dataset) { s.form.id = el.value; return; }
        if ('amImg' in el.dataset) { s.form.image_uri[Number(el.dataset.amImg)] = el.value; return; }
        return;
      }
      if ('lpText' in el.dataset) {
        livePreviewState().text = el.value;
        const send = $('[data-lp-act="send"]');
        if (send) send.disabled = !livePreviewState().connected || !el.value.trim();
        return;
      }
      if (el.dataset.k) {
        draftOf(state.endpointId)[el.dataset.k] = el.value;
        const wrap = el.closest('.prompt-area, .ta-wrap');
        if (wrap) {
          const counter = wrap.querySelector('.char-count');
          if (counter) {
            const max = Number(counter.dataset.max || 0);
            counter.textContent = `${el.value.length}/${max}`;
            counter.classList.toggle('over', el.value.length > max);
          }
        }
        scheduleDraftSave();
        scheduleReqPreview();
        if (el.dataset.k === '__path') renderEndpointHead(currentEndpoint());
      } else if (el.dataset.img !== undefined) {
        const key = el.closest('[data-imgs]').dataset.imgs;
        const arr = draftOf(state.endpointId)[key] || [];
        arr[Number(el.dataset.img)] = el.value;
        scheduleDraftSave();
        scheduleReqPreview();
      }
    });
    form.addEventListener('keydown', (e) => {
      if (!('lpText' in e.target.dataset)) return;
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        livePreviewSend();
      }
    });
    form.addEventListener('change', (e) => {
      const el = e.target;
      if (el.hasAttribute('data-avatar-select')) {
        const id = el.value;
        if (!id) return;
        const target = el.closest('[data-avatar-pick]').dataset.avatarPick;
        draftOf(state.endpointId)[target] = id;
        // 选了已有形象就清掉图片，避免二选一冲突
        const imageKey = state.endpointId === 's3-component-create' ? 'image_uri' : 'avatar.image_uri';
        draftOf(state.endpointId)[imageKey] = [];
        scheduleDraftSave();
        renderForm();
        renderRequestTab();
        toast('已填入形象 ID，预览与请求会同步更新', 'ok');
        return;
      }
      if (!el.dataset.k) return;
      const d = draftOf(state.endpointId);
      if (el.dataset.model === '1' && el.value === '__custom__') {
        d[el.dataset.k] = '';
        d['__custom_' + el.dataset.k] = 1;
        scheduleDraftSave();
        renderForm();
        renderRequestTab();
        return;
      }
      if (el.dataset.model === '1') delete d['__custom_' + el.dataset.k];
      d[el.dataset.k] = el.value;
      scheduleDraftSave();
      // 下拉变化可能影响联动字段可见性
      if (el.tagName === 'SELECT' || el.dataset.k === 'template' || el.dataset.k === 'audio') {
        renderForm();
      }
      renderRequestTab();
    });
    // 拖拽图片到投放区
    form.addEventListener('dragover', (e) => {
      const zone = e.target.closest('.drop-zone');
      if (!zone) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      zone.classList.add('drag');
    });
    form.addEventListener('dragleave', (e) => {
      const zone = e.target.closest('.drop-zone');
      if (!zone) return;
      if (e.relatedTarget && zone.contains(e.relatedTarget)) return;
      zone.classList.remove('drag');
    });
    form.addEventListener('drop', (e) => {
      const zone = e.target.closest('.drop-zone');
      if (!zone) return;
      e.preventDefault();
      zone.classList.remove('drag');
      const files = Array.from((e.dataTransfer && e.dataTransfer.files) || [])
        .filter((f) => /^image\//.test(f.type));
      if (!files.length) { toast('请拖入图片文件（png / jpg / webp）', 'warn'); return; }
      if (zone.hasAttribute('data-am-pickimg')) {
        readImageFile(files[0], (dataUrl) => {
          const f = amState().form;
          f.image_uri = Array.isArray(f.image_uri) ? f.image_uri : [];
          f.image_uri.push(dataUrl);
          refreshAvatarManager();
          toast('已拖入形象图片', 'ok');
        });
        return;
      }
      const key = zone.dataset.pickimg;
      const ep = currentEndpoint();
      const f = (ep.fields || []).find((x) => x.k === key);
      const cur = draftOf(state.endpointId)[key];
      const arr = Array.isArray(cur) ? cur.slice() : [];
      const room = f && f.max ? Math.max(0, f.max - arr.length) : files.length;
      if (!room) { toast(`最多 ${f.max} 张图片`, 'warn'); return; }
      files.slice(0, room).forEach((file) => addLocalImages(key, file));
    });

    form.addEventListener('click', (e) => {
      const gotoEp = e.target.closest('[data-goto-ep]');
      if (gotoEp) { gotoEndpoint(gotoEp.dataset.gotoEp); return; }
      /* 人设管理聚合页 */
      if (currentEndpoint().id === 'avatar-manager') {
        const amTab = e.target.closest('[data-am-tab]');
        if (amTab) { amState().tab = amTab.dataset.amTab; refreshAvatarManager(); return; }
        const amAct = e.target.closest('[data-am]');
        if (amAct) {
          const a = amAct.dataset.am;
          if (a === 'list') amDoList();
          else if (a === 'create') amDoCreate();
          else if (a === 'query') amDoQuery();
          else if (a === 'delete') amDoDelete();
          return;
        }
        const amQuery = e.target.closest('[data-am-query]');
        if (amQuery) { amGoQuery(amQuery.dataset.amQuery); return; }
        const amDel = e.target.closest('[data-am-del]');
        if (amDel) { amGoDel(amDel.dataset.amDel); return; }
        const amCopy = e.target.closest('[data-am-copy]');
        if (amCopy) { copyText(amCopy.dataset.amCopy).then((ok) => toast(ok ? '已复制人设 ID' : '复制失败', ok ? 'ok' : 'err')); return; }
        const amAdd = e.target.closest('[data-am-addimg]');
        if (amAdd) {
          const f = amState().form;
          f.image_uri = Array.isArray(f.image_uri) ? f.image_uri : [];
          f.image_uri.push('');
          refreshAvatarManager();
          return;
        }
        const amPick = e.target.closest('[data-am-pickimg]');
        if (amPick) {
          pickLocalImage((dataUrl) => {
            const f = amState().form;
            f.image_uri = Array.isArray(f.image_uri) ? f.image_uri : [];
            f.image_uri.push(dataUrl);
            refreshAvatarManager();
            toast('已转为 Base64 填入', 'ok');
          });
          return;
        }
        const amUp = e.target.closest('[data-am-upload]');
        if (amUp) {
          const idx = Number(amUp.dataset.amUpload);
          pickLocalImage((dataUrl) => {
            const f = amState().form;
            f.image_uri[idx] = dataUrl;
            refreshAvatarManager();
            toast('已转为 Base64 填入', 'ok');
          });
          return;
        }
        const amRm = e.target.closest('[data-am-rmimg]');
        if (amRm) {
          const idx = Number(amRm.dataset.amRmimg);
          const f = amState().form;
          f.image_uri = (f.image_uri || []).slice();
          f.image_uri.splice(idx, 1);
          refreshAvatarManager();
          return;
        }
        return;
      }
      const lpAct = e.target.closest('[data-lp-act]');
      if (lpAct) {
        const s = livePreviewState();
        const act = lpAct.dataset.lpAct;
        if (act === 'call') {
          s.connected = !s.connected;
          refreshLivePreview();
          toast(s.connected ? '已进入本地预览通话' : '已结束通话', 'ok');
        } else if (act === 'camera') {
          s.camera = s.camera === false;
          refreshLivePreview();
          toast(s.camera ? '画面已开启' : '画面已关闭（本地预览）', 'ok');
        } else if (act === 'send') {
          livePreviewSend();
        } else if (act === 'role') {
          const imageInput = $('#paramForm [data-pickimg]');
          if (imageInput) {
            imageInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
            imageInput.focus();
            toast('在「形象图片」里填入 URL 或上传本地图片，画面会同步更新', 'ok');
          }
        } else if (act === 'fullscreen') {
          const screen = lpAct.closest('.lp-stage').querySelector('.lp-screen');
          if (screen && screen.requestFullscreen) screen.requestFullscreen().catch(() => {});
        }
        return;
      }
      const lpTab = e.target.closest('[data-lp-tab]');
      if (lpTab) {
        livePreviewState().tab = lpTab.dataset.lpTab;
        refreshLivePreview();
        return;
      }
      const lpRatio = e.target.closest('[data-lp-ratio]');
      if (lpRatio) {
        livePreviewState().ratio = lpRatio.dataset.lpRatio;
        refreshLivePreview();
        return;
      }
      const avatarLoad = e.target.closest('[data-avatar-load]');
      if (avatarLoad) {
        loadAvatarOptions(true);
        return;
      }
      const adv = e.target.closest('[data-adv-toggle]');
      if (adv) {
        const open = !adv.classList.contains('open');
        adv.classList.toggle('open', open);
        adv.setAttribute('aria-expanded', String(open));
        const grid = adv.nextElementSibling;
        if (grid) grid.classList.toggle('hidden', !open);
        return;
      }
      const addBtn = e.target.closest('[data-addimg]');
      if (addBtn) {
        const key = addBtn.dataset.addimg;
        const ep = currentEndpoint();
        const f = (ep.fields || []).find((x) => x.k === key);
        const d = draftOf(state.endpointId);
        const arr = Array.isArray(d[key]) ? d[key].slice() : [];
        if (f && f.max && arr.length >= f.max) {
          toast(`最多 ${f.max} 张图片`, 'warn');
          return;
        }
        arr.push('');
        d[key] = arr;
        scheduleDraftSave();
        renderForm();
        return;
      }
      const upBtn = e.target.closest('[data-upload]');
      if (upBtn) {
        const key = upBtn.closest('[data-imgs]').dataset.imgs;
        const idx = Number(upBtn.dataset.upload);
        pickLocalImage((dataUrl) => {
          const d = draftOf(state.endpointId);
          const arr = Array.isArray(d[key]) ? d[key].slice() : [];
          arr[idx] = dataUrl;
          d[key] = arr;
          renderForm();
          scheduleDraftSave();
          toast('已转为 Base64 填入', 'ok');
        });
        return;
      }
      const pickZone = e.target.closest('[data-pickimg]');
      if (pickZone) {
        addLocalImages(pickZone.dataset.pickimg);
        return;
      }
      const audPick = e.target.closest('[data-audpick]');
      if (audPick) {
        const key = audPick.dataset.audpick;
        pickLocalFile('audio/*', (dataUrl) => {
          draftOf(state.endpointId)[key] = dataUrl;
          renderForm();
          scheduleDraftSave();
          renderRequestTab();
          toast('音频已转为 Base64 填入', 'ok');
        });
        return;
      }
      const audClear = e.target.closest('[data-audclear]');
      if (audClear) {
        draftOf(state.endpointId)[audClear.dataset.audclear] = '';
        renderForm();
        scheduleDraftSave();
        renderRequestTab();
        return;
      }
      const rmBtn = e.target.closest('[data-remove]');
      if (rmBtn) {
        const key = rmBtn.closest('[data-imgs]').dataset.imgs;
        const idx = Number(rmBtn.dataset.remove);
        const d = draftOf(state.endpointId);
        const arr = Array.isArray(d[key]) ? d[key].slice() : [];
        arr.splice(idx, 1);
        d[key] = arr;
        scheduleDraftSave();
        renderForm();
      }
    });

    // 发送 / 重置 / 复制地址
    $('#sendBtn').addEventListener('click', sendRequest);
    $('#copyPathBtn').addEventListener('click', async () => {
      const req = buildRequest(currentEndpoint(), activeConfig());
      const ok = await copyText(req.url);
      toast(ok ? '已复制请求地址' : '复制失败，请手动选择', ok ? 'ok' : 'err');
    });
    $('#resetBtn').addEventListener('click', () => {
      const ep = currentEndpoint();
      delete state.drafts[ep.id];
      ensureDefaults(ep);
      renderForm();
      renderRequestTab();
      scheduleDraftSave();
      toast('已恢复默认参数');
    });

    // Tab
    $('#respTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.tab');
      if (btn) switchTab(btn.dataset.tab);
    });

    // 响应区操作
    $('#respBody').addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-task]');
      if (!btn) return;
      const act = btn.dataset.task;
      if (act === 'stop') {
        stopPoll();
        if (state.task) {
          state.task.note = '已停止自动轮询';
          updateTaskCard();
        }
        return;
      }
      if (act === 'poll') {
        const cfg = activeConfig();
        if (!cfg || !state.task) return;
        startPoll(state.task.id, cfg);
        return;
      }
      if (act === 'query') {
        if (state.task) queryTask(state.task.id);
        return;
      }
      if (act === 'cancel') {
        if (!state.task) return;
        const ok = await confirmDialog('取消任务', `确定取消任务 ${state.task.id} 吗？已消耗的积分通常不予退还。`, '取消任务');
        if (!ok) return;
        const cfg = activeConfig();
        if (!cfg) return;
        const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
        if (cfg.apiKey) headers.Authorization = (cfg.auth === 'Bearer' ? 'Bearer ' : 'Token ') + cfg.apiKey;
        try {
          const data = await proxyFetch({
            url: `${(cfg.baseUrl || DEFAULT_BASE).replace(/\/+$/, '')}/ent/v2/tasks/${encodeURIComponent(state.task.id)}/cancel`,
            method: 'POST',
            headers,
            body: {},
          });
          if (data.ok) toast('已提交取消请求', 'ok');
          else toast(`取消失败：${data.status}`, 'err');
        } catch (err) {
          toast('取消失败：' + err.message, 'err');
        }
      }
    });

    // 请求 tab 复制
    $('#reqBody').addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-copy]');
      if (!btn) return;
      const ep = currentEndpoint();
      const cfg = activeConfig();
      const req = buildRequest(ep, cfg);
      let text = '';
      if (btn.dataset.copy === 'url') text = req.url;
      if (btn.dataset.copy === 'headers') text = Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`).join('\n');
      if (btn.dataset.copy === 'body') text = JSON.stringify(req.body || {}, null, 2);
      if (btn.dataset.copy === 'curl') text = curlText(req);
      const ok = await copyText(text);
      toast(ok ? '已复制' : '复制失败，请手动选择', ok ? 'ok' : 'err');
    });

    // 复制 / 下载响应
    $('#copyRespBtn').addEventListener('click', async () => {
      if (!state.response) return toast('还没有响应', 'warn');
      const text = state.response.json
        ? JSON.stringify(state.response.json, null, 2)
        : state.response.raw || state.response.error || '';
      const ok = await copyText(text);
      toast(ok ? '响应已复制' : '复制失败', ok ? 'ok' : 'err');
    });
    $('#saveRespBtn').addEventListener('click', () => {
      if (!state.response) return toast('还没有响应', 'warn');
      const text = state.response.json
        ? JSON.stringify(state.response.json, null, 2)
        : state.response.raw || state.response.error || '';
      const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `vidu-${state.response.endpointId}-${Date.now()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    });

    // 历史
    $('#historyBody').addEventListener('click', (e) => {
      if (e.target.id === 'clearHistory') {
        state.history = [];
        write(STORE.history, []);
        renderHistory();
        toast('历史已清空');
        return;
      }
      const item = e.target.closest('.history-item');
      if (!item) return;
      const h = state.history[Number(item.dataset.h)];
      if (!h) return;
      let json = null;
      try { json = h.response.raw ? JSON.parse(h.response.raw) : null; } catch (err) { json = null; }
      state.response = {
        at: h.at,
        endpointId: h.endpointId,
        endpointName: h.name,
        method: h.method,
        path: h.path,
        status: h.response.status,
        statusText: h.response.statusText,
        ok: h.response.ok,
        headers: h.response.headers || {},
        raw: h.response.raw || '',
        json,
        elapsedMs: h.elapsedMs || 0,
        error: h.response.error || '',
        request: h.request,
      };
      state.task = null;
      switchTab('resp');
      renderResponse();
    });

    // 使用说明 / Agent 面板
    $('#guideBtn') && $('#guideBtn').addEventListener('click', () => openGuide('start'));
    $('#guideCloseBtn') && $('#guideCloseBtn').addEventListener('click', closeGuide);
    $('#guideOverlay') && $('#guideOverlay').addEventListener('click', (e) => {
      if (e.target.id === 'guideOverlay') closeGuide();
    });
    $('#guideTabs') && $('#guideTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-guide]');
      if (btn) switchGuideTab(btn.dataset.guide);
    });
    $('#guideBody') && $('#guideBody').addEventListener('click', async (e) => {
      const copyBtn = e.target.closest('[data-guide-copy]');
      if (copyBtn) {
        const pre = copyBtn.closest('.ag-block') && copyBtn.closest('.ag-block').querySelector('pre');
        const ok = await copyText(pre ? pre.textContent : '');
        toast(ok ? '已复制' : '复制失败，请手动选择', ok ? 'ok' : 'err');
        return;
      }
      const jump = e.target.closest('[data-guide-jump]');
      if (jump) { switchGuideTab(jump.dataset.guideJump); return; }
      const ep = e.target.closest('[data-guide-ep]');
      if (ep) { gotoEndpoint(ep.dataset.guideEp); return; }
      if (e.target.closest('[data-agent-sync]')) { pushCurrentConfigToAgent(); return; }
      if (e.target.closest('[data-agent-reload]')) { loadAgentConfigs(); return; }
      if (e.target.closest('[data-agent-refresh]')) {
        state.agent.synced = false;
        syncAgentSchema();
        toast('正在重新同步接口定义');
        return;
      }
      const del = e.target.closest('[data-agent-del]');
      if (del) { removeAgentConfig(del.dataset.agentDel); }
    });

    // 主题（设置面板内）
    $('#themeSeg').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      const next = btn.dataset.themeVal === 'light' ? 'light' : 'dark';
      applyTheme(next);
      localStorage.setItem(STORE.theme, next);
    });

    // 快捷键
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.guideOpen) {
        closeGuide();
        return;
      }
      if (e.key === 'Escape' && $('#sidebar').classList.contains('open')) {
        setSideDrawer(false);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        sendRequest();
      }
    });

    window.addEventListener('beforeunload', () => {
      flushDraftSave();
    });
  }

  function pickLocalFile(accept, cb) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.addEventListener('change', () => {
      const f = input.files && input.files[0];
      if (!f) return;
      if (f.size > 20 * 1024 * 1024) toast('文件较大，Base64 后体积会再涨 1/3，注意接口上限', 'warn');
      const reader = new FileReader();
      reader.onload = () => cb(String(reader.result));
      reader.onerror = () => toast('读取文件失败', 'err');
      reader.readAsDataURL(f);
    });
    input.click();
  }

  function pickLocalImage(cb, file) {
    if (file) { readImageFile(file, cb); return; }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,image/jpeg,image/webp';
    input.addEventListener('change', () => {
      const f = input.files && input.files[0];
      if (f) readImageFile(f, cb);
    });
    input.click();
  }

  function readImageFile(file, cb) {
    if (file.size > 8 * 1024 * 1024) {
      toast('图片大于 8MB，Base64 后可能超出接口限制', 'warn');
    }
    const reader = new FileReader();
    reader.onload = () => cb(String(reader.result));
    reader.onerror = () => toast('读取图片失败', 'err');
    reader.readAsDataURL(file);
  }

  /** 把本地图片追加到某个图片字段（点击投放区或拖拽进来） */
  function addLocalImages(key, file) {
    const ep = currentEndpoint();
    const f = (ep.fields || []).find((x) => x.k === key);
    const d = draftOf(state.endpointId);
    const arr = Array.isArray(d[key]) ? d[key].slice() : [];
    if (f && f.max && arr.length >= f.max) {
      toast(`最多 ${f.max} 张图片`, 'warn');
      return;
    }
    pickLocalImage((dataUrl) => {
      const dd = draftOf(state.endpointId);
      const a = Array.isArray(dd[key]) ? dd[key].slice() : [];
      a.push(dataUrl);
      dd[key] = a;
      renderForm();
      scheduleDraftSave();
      renderRequestTab();
      toast('已转为 Base64 填入', 'ok');
    }, file);
  }

  let draftTimer = null;
  function scheduleDraftSave() {
    if (draftTimer) clearTimeout(draftTimer);
    draftTimer = setTimeout(flushDraftSave, 450);
  }
  function flushDraftSave() {
    if (draftTimer) { clearTimeout(draftTimer); draftTimer = null; }
    if (write(STORE.drafts, state.drafts)) return;
    // 空间不足时丢掉 Base64 图片，只保留其他字段
    const slim = {};
    Object.keys(state.drafts).forEach((eid) => {
      slim[eid] = {};
      Object.keys(state.drafts[eid]).forEach((k) => {
        const v = state.drafts[eid][k];
        if (Array.isArray(v) && v.some((s) => typeof s === 'string' && s.startsWith('data:'))) return;
        slim[eid][k] = v;
      });
    });
    if (write(STORE.drafts, slim)) toast('本地存储空间不足，已跳过 Base64 图片的草稿保存', 'warn');
  }

  let previewTimer = null;
  function scheduleReqPreview() {
    if (previewTimer) clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      if (state.tab === 'req') renderRequestTab();
    }, 160);
  }

  /* ------------------------------ 资产库 ------------------------------ */
  const ASSET_ROOT = '/api/assets';
  const KIND_LABEL = { video: '视频', image: '图片', audio: '音频', file: '文件' };
  const assetState = {
    items: [], stats: {}, statsText: '', type: 'all', q: '', source: '', tag: '',
    sort: 'new', selected: new Set(), loading: false, loaded: false, viewerId: '',
    metaTimer: null, busy: false,
  };

  function fmtBytes(n) {
    n = Number(n) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(0) + ' KB';
    if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB';
    return (n / 1073741824).toFixed(2) + ' GB';
  }

  const mediaUrl = (file) => (file ? '/media/' + encodeURIComponent(file) : '');

  async function assetApi(path, opts = {}) {
    const init = { method: opts.method || 'GET' };
    if (opts.body !== undefined) {
      init.headers = { 'Content-Type': 'application/json' };
      init.body = JSON.stringify(opts.body);
    }
    const res = await fetch(ASSET_ROOT + path, init);
    let data = {};
    try { data = await res.json(); } catch (e) { data = {}; }
    if (!res.ok) throw new Error(data.error || 'HTTP ' + res.status);
    return data;
  }

  async function loadAssets(silent) {
    if (assetState.loading) return;
    assetState.loading = true;
    try {
      const data = await assetApi('');
      assetState.items = Array.isArray(data.assets) ? data.assets : [];
      assetState.stats = data.stats || {};
      assetState.statsText = data.statsText || '';
      assetState.loaded = true;
      renderAssetCounts();
      renderAssetFilters();
      renderAssets();
      if (!silent && assetState.items.length) {
        toast(`资产库已更新：${assetState.items.length} 个文件 · ${assetState.statsText}`, 'ok');
      }
    } catch (e) {
      toast('资产库加载失败：' + e.message, 'err');
    } finally {
      assetState.loading = false;
    }
  }

  function renderAssetCounts() {
    const s = assetState.stats || {};
    $('#cntAll').textContent = s.total || 0;
    $('#cntVideo').textContent = s.video || 0;
    $('#cntImage').textContent = s.image || 0;
    $('#cntAudio').textContent = s.audio || 0;
    $('#cntFav').textContent = s.favorite || 0;
    $('#assetCount').textContent = s.total ? `${s.total} · ${assetState.statsText}` : '0';
  }

  function renderAssetFilters() {
    const sources = new Map();
    const tags = new Set();
    assetState.items.forEach((it) => {
      if (it.endpoint) sources.set(it.endpoint, it.endpointName || it.endpoint);
      (it.tags || []).forEach((t) => tags.add(t));
    });
    const srcSel = $('#assetSource');
    srcSel.innerHTML = '<option value="">全部来源</option>' +
      Array.from(sources).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('');
    if (assetState.source && !sources.has(assetState.source)) assetState.source = '';
    srcSel.value = assetState.source;

    const tagSel = $('#assetTag');
    tagSel.innerHTML = '<option value="">全部标签</option>' +
      Array.from(tags).sort().map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
    if (assetState.tag && !tags.has(assetState.tag)) assetState.tag = '';
    tagSel.value = assetState.tag;
  }

  function filteredAssets() {
    const q = assetState.q.trim().toLowerCase();
    const list = assetState.items.filter((it) => {
      if (assetState.type === 'fav') {
        if (!it.favorite) return false;
      } else if (assetState.type !== 'all' && it.type !== assetState.type) {
        return false;
      }
      if (assetState.source && it.endpoint !== assetState.source) return false;
      if (assetState.tag && !(it.tags || []).includes(assetState.tag)) return false;
      if (q) {
        const hay = [it.name, it.prompt, it.taskId, it.model, it.endpointName, (it.tags || []).join(' ')]
          .join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const by = assetState.sort;
    list.sort((a, b) => {
      if (by === 'old') return (a.createdAt || 0) - (b.createdAt || 0);
      if (by === 'size') return (b.bytes || 0) - (a.bytes || 0);
      if (by === 'name') {
        return String(a.name || a.prompt || '').localeCompare(String(b.name || b.prompt || ''), 'zh');
      }
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
    return list;
  }

  function assetTitle(it) {
    if (it.name) return it.name;
    const p = String(it.prompt || '').trim();
    if (p) return p.length > 26 ? p.slice(0, 26) + '…' : p;
    if (it.taskId) return '任务 ' + it.taskId.slice(-8);
    return '未命名' + (KIND_LABEL[it.type] || '文件');
  }

  function assetThumbHtml(it) {
    if (it.type === 'image') {
      return `<img src="${mediaUrl(it.file)}" alt="" loading="lazy" decoding="async">`;
    }
    if (it.type === 'video' && it.thumb) {
      return `<img src="${mediaUrl(it.thumb)}" alt="" loading="lazy" decoding="async">`;
    }
    if (it.type === 'video') {
      return `<span class="ph">
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="14" height="14" rx="3"/><path d="m16.5 12 5-3v6l-5-3Z"/></svg>
      </span>`;
    }
    if (it.type === 'audio') {
      return `<span class="ph-audio">${[14, 22, 10, 28, 18, 32, 12, 24, 16, 30, 11, 20]
        .map((h, i) => `<span style="height:${h}px;animation-delay:${i * 0.09}s"></span>`).join('')}</span>`;
    }
    return `<span class="ph">
      <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M14 3v5h5"/><path d="M19 21H5V3h9l5 5v13Z"/></svg>
    </span>`;
  }

  function assetCardHtml(it) {
    const sel = assetState.selected.has(it.id);
    const ext = (it.file.split('.').pop() || '').toUpperCase();
    return `<article class="asset-card ${sel ? 'sel' : ''}" data-id="${esc(it.id)}">
      <div class="asset-thumb" data-act="open" title="${esc(it.name || it.prompt || '查看')}">
        ${assetThumbHtml(it)}
        <button class="asset-pick ${sel ? 'on' : ''}" data-act="pick" type="button" aria-label="选择">
          <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="m5 12 5 5L19 7"/></svg>
        </button>
        <span class="asset-badge">${esc(ext)} · ${fmtBytes(it.bytes)}</span>
        <button class="asset-fav-btn ${it.favorite ? 'on' : ''}" data-act="fav" type="button" aria-label="收藏">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="${it.favorite ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="m12 3.6 2.6 5.3 5.9.9-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.8l5.9-.9Z"/></svg>
        </button>
      </div>
      <div class="asset-card-meta" data-act="open">
        <div class="asset-name ${it.name ? '' : 'empty'}">${esc(assetTitle(it))}</div>
        <div class="asset-sub">
          <span>${esc(it.endpointName || KIND_LABEL[it.type] || '本机')}</span>
          <span class="sep">·</span>
          <span>${fmtTime(it.createdAt)}</span>
        </div>
        ${(it.tags && it.tags.length) ? `<div class="asset-tagline">${it.tags.map((t) => `<span class="asset-chip">${esc(t)}</span>`).join('')}</div>` : ''}
      </div>
    </article>`;
  }

  function renderAssets() {
    const list = filteredAssets();
    const grid = $('#assetGrid');
    const empty = $('#assetEmpty');
    grid.innerHTML = list.map(assetCardHtml).join('');
    const noneAtAll = !assetState.items.length;
    if (!list.length) {
      empty.hidden = false;
      $('#assetEmptyTitle').textContent = noneAtAll ? '资产库还是空的' : '没有符合条件的资产';
      $('#assetEmptyText').textContent = noneAtAll
        ? '生成结果出来后点「存为资产」，或从已有链接导入；开启自动保存后任务完成会自动入库。'
        : '换个类型、清空搜索或标签筛选再看看。';
      $('#assetEmptyImport').textContent = noneAtAll ? '从链接导入' : '清空筛选';
    } else {
      empty.hidden = true;
    }
    renderSelBar();
  }

  function renderSelBar() {
    const bar = $('#assetSelBar');
    const n = assetState.selected.size;
    bar.hidden = n === 0;
    $('#assetSelCount').textContent = n;
  }

  function togglePick(id, force) {
    const on = force !== undefined ? force : !assetState.selected.has(id);
    if (on) assetState.selected.add(id);
    else assetState.selected.delete(id);
    const card = document.querySelector(`.asset-card[data-id="${id}"]`);
    if (card) {
      card.classList.toggle('sel', on);
      const pick = card.querySelector('.asset-pick');
      if (pick) pick.classList.toggle('on', on);
    }
    renderSelBar();
  }

  async function patchAsset(id, patch) {
    try {
      const data = await assetApi('/meta', { method: 'POST', body: Object.assign({ id }, patch) });
      const idx = assetState.items.findIndex((x) => x.id === id);
      if (idx >= 0 && data.asset) assetState.items[idx] = data.asset;
      renderAssetCounts();
      return data.asset;
    } catch (e) {
      toast('保存失败：' + e.message, 'err');
      return null;
    }
  }

  async function deleteAssetIds(ids) {
    if (!ids.length) return;
    try {
      const q = ids.map((i) => encodeURIComponent(i)).join(',');
      const data = await assetApi('?ids=' + q, { method: 'DELETE' });
      const gone = new Set(data.deleted || ids);
      assetState.items = assetState.items.filter((it) => !gone.has(it.id));
      assetState.selected.clear();
      if (gone.has(assetState.viewerId)) closeViewer();
      assetState.stats = data.stats || assetState.stats;
      renderAssetCounts();
      renderAssetFilters();
      renderAssets();
      toast(`已删除 ${(data.deleted || []).length} 个资产`, 'ok');
    } catch (e) {
      toast('删除失败：' + e.message, 'err');
    }
  }

  /* ---- 详情预览 ---- */
  function openViewer(id) {
    const it = assetState.items.find((x) => x.id === id);
    if (!it) return;
    assetState.viewerId = id;
    const stage = $('#avStage');
    const src = mediaUrl(it.file);
    if (it.type === 'image') {
      stage.innerHTML = `<img src="${src}" alt="${esc(it.name)}">`;
    } else if (it.type === 'video') {
      stage.innerHTML = `<video src="${src}" controls autoplay playsinline ${it.thumb ? `poster="${mediaUrl(it.thumb)}"` : ''}></video>`;
    } else if (it.type === 'audio') {
      stage.innerHTML = `<div class="av-audio-wrap">
        <div class="big-wave">${[26, 40, 18, 52, 34, 60, 22, 46, 30, 56, 20, 38]
          .map((h) => `<span style="height:${h}px"></span>`).join('')}</div>
        <audio src="${src}" controls autoplay></audio>
      </div>`;
    } else {
      stage.innerHTML = `<a class="ghost-btn" href="${src}" download>下载文件</a>`;
    }
    renderViewerSide(it);
    $('#assetViewer').hidden = false;
  }

  function currentViewer() {
    return assetState.items.find((x) => x.id === assetState.viewerId) || null;
  }

  function renderViewerSide(it) {
    $('#avKind').textContent = KIND_LABEL[it.type] || '文件';
    $('#avName').value = it.name || '';
    $('#avName').placeholder = it.prompt ? String(it.prompt).slice(0, 40) : '给这个资产起个名字';

    $('#avTags').innerHTML = (it.tags || []).map((t) => `<span class="av-tag">${esc(t)}
      <button type="button" data-tag-del="${esc(t)}" title="移除">×</button></span>`).join('')
      + `<button class="av-tag-add" id="avTagAdd" type="button">+ 标签</button>`;

    const rows = [
      ['类型', KIND_LABEL[it.type] + ' · ' + (it.file.split('.').pop() || '').toUpperCase()],
      ['体积', fmtBytes(it.bytes)],
      ['来源', it.endpointName || it.endpoint || '—'],
      ['模型', it.model || '—'],
      ['任务', it.taskId || '—'],
      ['积分', it.credits === null || it.credits === undefined ? '—' : it.credits],
      ['生成', fmtTime(it.createdAt)],
      ['文件', it.file],
    ];
    $('#avMeta').innerHTML = rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(String(v))}</dd>`).join('');
    $('#avPrompt').textContent = it.prompt || '';

    const fav = $('#avFavBtn');
    fav.textContent = it.favorite ? '取消收藏' : '收藏';
    fav.dataset.id = it.id;
    $('#avOpenBtn').href = it.sourceUrl || mediaUrl(it.file);
    $('#avDownloadBtn').dataset.id = it.id;
    $('#avDeleteBtn').dataset.id = it.id;
  }

  function closeViewer() {
    const v = $('#avStage');
    const vid = v.querySelector('video, audio');
    if (vid) { try { vid.pause(); } catch (e) { /* ignore */ } }
    v.innerHTML = '';
    $('#assetViewer').hidden = true;
    assetState.viewerId = '';
  }

  function downloadAsset(it) {
    const a = document.createElement('a');
    a.href = mediaUrl(it.file);
    a.download = it.name || it.file;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  /* ---- 台账：从响应结果入库 ---- */
  function currentTaskMeta() {
    const ep = ENDPOINTS.find((e) => e.id === state.endpointId) || {};
    const d = draftOf(state.endpointId) || {};
    return {
      endpoint: ep.id || '',
      endpointName: ep.name || '',
      model: d.model ? String(d.model) : '',
      prompt: String(d.prompt || d.text || '').slice(0, 600),
      taskId: (state.task && state.task.id) || '',
      credits: state.task ? state.task.credits : null,
    };
  }

  async function importItems(items, btn) {
    if (!items.length) {
      toast('没有可保存的结果', 'warn');
      return;
    }
    if (btn) { btn.disabled = true; btn.textContent = '保存中…'; }
    try {
      const data = await assetApi('/import', { method: 'POST', body: { items } });
      const added = (data.added || []).length;
      const errors = data.errors || [];
      const skipped = (data.skipped || []).length;
      if (added) {
        toast(`已保存 ${added} 个资产到本机资产库`, 'ok');
        await loadAssets();
        if (btn) {
          btn.classList.add('done');
          btn.textContent = '已存为资产';
        }
      } else if (skipped) {
        toast('这些结果已经在资产库里了', 'warn');
        if (btn) { btn.classList.add('done'); btn.textContent = '已存为资产'; }
      } else if (errors.length) {
        toast('保存失败：' + errors[0].error, 'err');
      }
    } catch (e) {
      toast('保存失败：' + e.message, 'err');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function saveCurrentToAssets(btn) {
    const res = state.response;
    if (!res || !res.json) return;
    const meta = currentTaskMeta();
    const items = mediaItems(res.json, res.endpointId).map((it) => Object.assign({}, meta, {
      url: it.url,
      type: it.type,
      coverUrl: it.cover || '',
      taskId: meta.taskId,
    }));
    return importItems(items, btn);
  }

  const AUTOSAVE_KEY = 'vidu.autosave.v1';
  function autoSaveOn() {
    return localStorage.getItem(AUTOSAVE_KEY) !== '0';
  }

  async function autoSaveTask() {
    if (!autoSaveOn()) return;
    const res = state.response;
    const task = state.task;
    if (!task || !Array.isArray(task.creations) || !task.creations.length) return;
    const meta = currentTaskMeta();
    const items = task.creations.filter((c) => c && c.url).map((c) => Object.assign({}, meta, {
      url: c.url,
      coverUrl: c.cover_url || '',
      type: mediaKindOf(c.url, state.endpointId),
    }));
    if (!items.length) return;
    try {
      const data = await assetApi('/import', { method: 'POST', body: { items } });
      if ((data.added || []).length) {
        toast(`已自动存入资产库 ${data.added.length} 个`, 'ok');
        if (!assetState.loaded) renderAssetCounts();
        else loadAssets(true);
      }
    } catch (e) {
      /* 自动保存失败不打扰用户 */
    }
  }

  function mediaKindOf(url, endpointId) {
    const kind = mediaKind(url);
    if (kind !== 'link') return kind;
    return endpointId === 'reference2image'
      ? 'image'
      : (endpointId === 'text2audio' || endpointId === 'timing2audio' ? 'audio' : 'video');
  }

  function openAssets() {
    $('#assetOverlay').hidden = false;
    $('#assetOverlay').classList.add('open');
    renderAssets();
    loadAssets(true);
  }

  function closeAssets() {
    closeViewer();
    $('#assetOverlay').hidden = true;
    $('#assetOverlay').classList.remove('open');
  }

  function resetAssetFilter() {
    assetState.type = 'all';
    assetState.q = '';
    assetState.source = '';
    assetState.tag = '';
    $('#assetSearch').value = '';
    $('#assetSource').value = '';
    $('#assetTag').value = '';
    $$('#assetTypeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.type === 'all'));
    renderAssets();
  }

  function openImportDialog() {
    $('#importUrls').value = '';
    $('#importTags').value = '';
    $('#importError').classList.add('hidden');
    const dlg = $('#importDialog');
    if (!dlg.open) dlg.showModal();
    setTimeout(() => $('#importUrls').focus(), 60);
  }

  async function doImportUrls() {
    const lines = $('#importUrls').value
      .split(/[\r\n]+/).map((s) => s.trim()).filter(Boolean);
    const err = $('#importError');
    if (!lines.length) {
      err.textContent = '至少填一个链接';
      err.classList.remove('hidden');
      return;
    }
    if (lines.some((u) => !/^https?:\/\//i.test(u))) {
      err.textContent = '链接需要以 http:// 或 https:// 开头';
      err.classList.remove('hidden');
      return;
    }
    const tags = $('#importTags').value.split(/[,，]/).map((s) => s.trim()).filter(Boolean);
    const btn = $('#importOkBtn');
    btn.disabled = true;
    btn.textContent = '下载中…';
    try {
      const data = await assetApi('/import', { method: 'POST', body: { items: lines.map((url) => ({ url, tags })) } });
      const added = (data.added || []).length;
      const errors = data.errors || [];
      const skipped = (data.skipped || []).length;
      if (added) {
        $('#importDialog').close();
        await loadAssets();
        toast(`已导入 ${added} 个资产${skipped ? `，跳过 ${skipped}` : ''}`, 'ok');
      } else if (skipped && !errors.length) {
        $('#importDialog').close();
        toast('这些链接已经在资产库里了', 'warn');
      } else {
        err.textContent = errors.length ? errors[0].error : '导入失败';
        err.classList.remove('hidden');
      }
    } catch (e) {
      err.textContent = e.message;
      err.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = '开始导入';
    }
  }

  function addTagInline() {
    const wrap = $('#avTags');
    if (!wrap || $('#avTagInput')) {
      if ($('#avTagInput')) $('#avTagInput').focus();
      return;
    }
    const btn = $('#avTagAdd');
    if (!btn) return;
    const input = document.createElement('input');
    input.id = 'avTagInput';
    input.className = 'av-tag-input';
    input.maxLength = 24;
    input.placeholder = '标签名 ↵';
    btn.replaceWith(input);
    input.focus();
    let done = false;
    const finish = async () => {
      if (done) return;
      done = true;
      const val = input.value.trim();
      const it = currentViewer();
      if (input.isConnected) input.remove();
      if (!it) return;
      if (!val || (it.tags || []).includes(val)) {
        renderViewerSide(it);
        return;
      }
      const updated = await patchAsset(it.id, { tags: (it.tags || []).concat(val) });
      if (updated) {
        renderViewerSide(updated);
        renderAssets();
        renderAssetFilters();
      } else {
        renderViewerSide(it);
      }
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); finish(); }
      if (e.key === 'Escape') { e.stopPropagation(); done = true; input.remove(); const it = currentViewer(); if (it) renderViewerSide(it); }
    });
    input.addEventListener('blur', finish);
  }

  /* ------------------------------ 使用说明 / Agent ------------------------------ */
  const AGENT_ROOT = '/api/agent';

  function gotoEndpoint(id) {
    if (!ENDPOINTS.some((ep) => ep.id === id)) return;
    stopPoll();
    state.task = null;
    state.endpointId = id;
    localStorage.setItem(STORE.endpoint, id);
    renderEndpointNav();
    renderForm();
    renderRequestTab();
    renderResponse();
    closeGuide();
    if (id === 's3-live-create' || id === 's3-component-create') loadAvatarOptions();
  }

  /** 把前端的接口定义压成可序列化的 schema，供 Agent 读取 */
  function schemaSnapshot() {
    const KEEP = ['k', 'label', 'type', 'req', 'def', 'hint', 'in', 'max', 'single', 'full',
      'counter', 'options', 'placeholder', 'adv', 'uiOnly'];
    const slim = (f) => {
      const out = {};
      KEEP.forEach((key) => { if (f[key] !== undefined) out[key] = f[key]; });
      // 条件显示的必填字段（如数字人 audio / text）交给服务端做「至少填一个」校验
      if (typeof f.showIf === 'function') out.conditional = true;
      return out;
    };
    return {
      generatedAt: new Date().toISOString(),
      tool: 'vidu-console',
      groups: groupNames(),
      // 侧栏目录：平铺分类把接口放在 endpoints 里，带子分组的分类放在 groups 里
      domains: navSections().map((sec) => ({
        id: sec.id,
        name: sec.name,
        count: sec.count,
        endpoints: sec.items.map((ep) => ep.id),
        groups: sec.groups.map((g) => ({ name: g.name, endpoints: g.items.map((ep) => ep.id) })),
      })),
      models: MODEL_SPECS,
      errorHints: ERROR_HINTS,
      endpoints: ENDPOINTS.filter((ep) => !ep.virtual).map((ep) => ({
        id: ep.id,
        group: ep.group,
        name: ep.name,
        method: ep.method,
        path: ep.path,
        desc: ep.desc,
        pathParams: (ep.pathParams || []).map(slim),
        fields: (ep.fields || []).map(slim),
        sample: ep.sample || null,
      })),
    };
  }

  async function syncAgentSchema() {
    try {
      const res = await fetch(AGENT_ROOT + '/schema', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(schemaSnapshot()),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || '同步失败');
      state.agent.synced = true;
      state.agent.count = data.endpoints || 0;
      state.agent.at = Date.now();
      state.agent.error = '';
    } catch (e) {
      state.agent.synced = false;
      state.agent.error = e.message;
    }
    if (state.guideOpen && state.guideTab === 'agent') renderGuide();
  }

  async function loadAgentConfigs() {
    try {
      const res = await fetch(AGENT_ROOT + '/configs');
      const data = await res.json();
      state.agent.configs = Array.isArray(data.configs) ? data.configs : [];
    } catch (e) {
      state.agent.configs = [];
    }
    if (state.guideOpen && state.guideTab === 'agent') renderGuide();
  }

  async function pushCurrentConfigToAgent() {
    const cfg = activeConfig();
    if (!cfg) return toast('先在侧栏新增一套配置', 'err');
    if (!cfg.apiKey) return toast('当前配置缺少 API Key', 'err');
    try {
      const res = await fetch(AGENT_ROOT + '/configs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cfg.name,
          apiKey: cfg.apiKey,
          baseUrl: cfg.baseUrl,
          auth: cfg.auth,
          note: cfg.note || '',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || '同步失败');
      toast('已把当前配置交给 Agent 使用', 'ok');
      loadAgentConfigs();
    } catch (e) {
      toast('同步失败：' + e.message, 'err');
    }
  }

  async function removeAgentConfig(id) {
    try {
      await fetch(AGENT_ROOT + '/configs?id=' + encodeURIComponent(id), { method: 'DELETE' });
      toast('已从 Agent 配置中移除', 'ok');
    } catch (e) {
      toast('删除失败', 'err');
    }
    loadAgentConfigs();
  }

  /* ---------- 抽屉 ---------- */
  function openGuide(tab) {
    state.guideOpen = true;
    state.guideTab = tab || state.guideTab || 'start';
    const ov = $('#guideOverlay');
    if (!ov) return;
    ov.hidden = false;
    // 强制一次回流再加 open，保证过渡生效；不依赖 rAF（后台标签页里会被挂起）
    void ov.offsetWidth;
    ov.classList.add('open');
    $$('#guideTabs .tab').forEach((b) => b.classList.toggle('active', b.dataset.guide === state.guideTab));
    renderGuide();
    if (state.guideTab === 'agent') { loadAgentConfigs(); syncAgentSchema(); }
  }

  function closeGuide() {
    const ov = $('#guideOverlay');
    if (!ov) return;
    state.guideOpen = false;
    ov.classList.remove('open');
    setTimeout(() => { if (!state.guideOpen) ov.hidden = true; }, 180);
  }

  function switchGuideTab(tab) {
    state.guideTab = tab;
    $$('#guideTabs .tab').forEach((b) => b.classList.toggle('active', b.dataset.guide === tab));
    renderGuide();
    if (tab === 'agent') { loadAgentConfigs(); if (!state.agent.synced) syncAgentSchema(); }
  }

  function renderGuide() {
    const body = $('#guideBody');
    if (!body) return;
    if (state.guideTab === 'api') body.innerHTML = guideApiHTML();
    else if (state.guideTab === 'agent') body.innerHTML = guideAgentHTML();
    else body.innerHTML = guideStartHTML();
  }

  function guideStartHTML() {
    const steps = [
      ['配置 Key', '点右上角齿轮「设置」→ 新增配置，填名称与 API Key；同一面板里还能切深色 / 浅色。国内用 <code>api.vidu.cn</code>，海外改成 <code>api.vidu.com</code>。'],
      ['选接口', '侧栏按「视频生成 / 图像生成 / 音频生成 / 数字人 / 记忆库 / 账户与任务」分组，共 ' + ENDPOINTS.filter((ep) => !ep.virtual).length + ' 个接口。手机端点左上角菜单打开。'],
      ['填参数', '提示词在卡片最上方；种子、水印、回调等在「高级参数」里，不展开也能发送。图片可点击或拖拽，自动转 Base64。'],
      ['发送请求', '点「发送」或按 <kbd>Ctrl</kbd> + <kbd>Enter</kbd>。缺必填项会直接提示，不会发出空请求。'],
      ['看结果', '「响应」看状态码与 JSON，「请求」可一键复制 cURL，「历史」保留最近 30 次。'],
      ['等任务', '生成类接口会自动轮询任务，成功后直接内嵌播放；点「停止」可改为手动查询。'],
      ['存资产', '结果出来后点「存为资产」，或勾选「任务完成后自动存」。文件会下载到本机，链接过期也不怕。'],
    ];
    return `
      <div class="guide-sec">
        <h3>七步跑通</h3>
        <ol class="gd-steps">
          ${steps.map(([t, d], i) => `<li><span class="gd-num">${i + 1}</span><div><b>${t}</b><p>${d}</p></div></li>`).join('')}
        </ol>
      </div>
      <div class="guide-sec">
        <h3>资产库</h3>
        <p class="gd-lead">生成结果链接只有 1 小时，资产库会把文件<b>下载到本机</b> <code>data/assets/</code>，过期也能继续看。</p>
        <ul class="gd-notes">
          <li>顶栏「资产库」进入，按<b>视频 / 图片 / 音频</b>自动分类，支持搜索提示词、按来源接口和标签筛选。</li>
          <li>点卡片看大图或播放，右侧可改名、加标签、收藏；批量选中后能统一收藏、打标签、下载、删除。</li>
          <li>也能「从链接导入」——把旧结果的地址粘进来，服务端直接抓取落盘（链接必须还没过期）。</li>
        </ul>
      </div>
      <div class="guide-sec">
        <h3>S3 实时怎么积分</h3>
        <p class="gd-lead">上面那群 <b>S3</b> 接口是实时产品的<b>服务端部分</b>：建会话、查账单、查录播、管资产。真正的通话要靠 <b>WebSocket 信令</b> + <b>RTC 音视频</b>，那两段没法用「发一个请求看一个 JSON」的方式跑，所以这里只覆盖 HTTP 这一段。</p>
        <ul class="gd-notes">
          <li><b>数字人（Avatar 标准版）</b>：<code>POST /live/s_avatar/realtime</code> 建会话 → 拿 <code>live.id</code>、<code>client_secret</code>、<code>rtc</code> → 浏览器连 <code>wss://…/live/ws/live/connect</code> 发 <code>type=1</code> 初始化，收到 <code>type=2</code> 且 <code>success=true</code> 才可发指令 → 用 RTC 凭证入会收发音视频 → 挂断发 <code>type=5</code>。</li>
          <li><b>视频编辑</b>：<code>POST /live/v1/streams</code>（模型必须写 <code>vidu-s3</code>）→ 连 <code>wss://…/live/s_editing/realtime/{live_id}/stream</code> → 推原始视频、订阅 <code>render_uid</code> 的画面 → 改效果发 <code>type=19</code>，结果看 <code>type=104</code>（<code>source=editing</code>）。</li>
          <li>创建成功后响应区会出现<b>会话卡片</b>，里面直接给出拼好的 WS 地址，点一下就能复制，省得自己拼 <code>client_secret</code>。</li>
          <li>计费：每秒 <b>1 积分</b>，余额低于 45 积分不能发起。结束后用「查询会话与账单」读 <code>billed_seconds</code> / <code>credits_cost</code>，或用「会话历史」翻所有场次 —— 这是实时会话唯一能查账单的地方。</li>
          <li>鉴权有个坑：Avatar 文档写 <code>Authorization: Token vda_xxx</code>，Editing 文档写 <code>Authorization: vda_xxx</code> 不带前缀。默认按 Token 发送，返回 401 时在「高级参数 → Authorization 写法」切成「裸 Key」。</li>
        </ul>
      </div>
      <div class="guide-sec">
        <h3>三个提醒</h3>
        <ul class="gd-notes">
          <li>生成结果链接会过期（主站文档标注 <b>1 小时</b>），错峰任务最长 48 小时出片，记得存进资产库。</li>
          <li>数字人默认<b>带水印</b>，要关闭需显式传 <code>watermark: false</code>；它的 <code>image</code> 是字符串不是数组。</li>
          <li>配置、草稿、历史存在浏览器本地；资产文件与索引存在本机 <code>data/</code> 目录。</li>
        </ul>
      </div>
      <div class="guide-sec">
        <h3>想接 AI Agent？</h3>
        <p class="gd-lead">本服务已预置一组本机 HTTP 接口，Agent 可以自己选接口、建任务、等结果，不需要打开浏览器。</p>
        <button class="gd-jump" data-guide-jump="agent" type="button">
          查看 Agent 接入
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
        </button>
      </div>`;
  }

  function guideEpHtml(ep) {
    return `
      <button class="gd-ep" data-guide-ep="${esc(ep.id)}" type="button">
        <span class="method-badge ${String(ep.method).toLowerCase()}">${esc(ep.method)}</span>
        <span class="gd-ep-name">${esc(ep.name)}</span>
        <code>${esc(ep.path)}</code>
        <span class="gd-ep-go">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 6 6 6-6 6"/></svg>
        </span>
      </button>`;
  }

  function guideApiHTML() {
    const secs = navSections();
    return `
      <div class="guide-sec">
        <h3>接口速查<span class="gd-count">${ENDPOINTS.filter((ep) => !ep.virtual).length}</span></h3>
        <p class="gd-lead">按「${secs.map((s) => esc(s.name)).join(' / ')}」分类，点任意一行即可切到该接口。</p>
      </div>
      ${secs.map((sec) => `
        <div class="guide-sec gd-domain">
          <h3 class="gd-domain-title">${esc(sec.name)}<span class="gd-count">${sec.count}</span></h3>
          ${sec.groups.length
            ? sec.groups.map((g) => `
                <div class="gd-group">
                  <h4>${esc(g.name)}<span class="gd-count">${g.items.length}</span></h4>
                  <div class="gd-ep-list">${g.items.map(guideEpHtml).join('')}</div>
                </div>`).join('')
            : `<div class="gd-ep-list gd-ep-flat">${sec.items.map(guideEpHtml).join('')}</div>`}
        </div>`).join('')}`;
  }

  function guideAgentHTML() {
    const base = location.origin;
    const a = state.agent;
    let dot = 'wait';
    let label = '正在检测 Agent 服务…';
    if (a.error) { dot = 'err'; label = 'Agent 接口未就绪'; }
    else if (a.synced) { dot = 'ok'; label = `Agent 就绪 · 已同步 ${a.count} 个接口${a.at ? ' · ' + fmtTime(a.at) : ''}`; }

    const cfgList = a.configs.length
      ? a.configs.map((c) => `
          <div class="ag-cfg">
            <span class="ag-cfg-main">
              <b>${esc(c.name)}</b>
              <code>${esc(c.apiKey)}</code>
            </span>
            <span class="ag-cfg-base">${esc(String(c.baseUrl || '').replace(/^https?:\/\//, ''))}</span>
            <button class="icon-btn xs danger" data-agent-del="${esc(c.id)}" type="button" title="移除">
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16M10 11v6M14 11v6"/><path d="M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>
            </button>
          </div>`).join('')
      : '<p class="ag-empty">服务端还没有配置。Agent 也可以直接调接口，但需要一套 Key。</p>';

    const prompt = [
      '你在操作本机的 Vidu 调试台 Agent API，基地址 ' + base + '。',
      '开始前先 GET /api/agent 读能力清单，再 GET /api/agent/endpoints 选接口；需要参数细节时 GET /api/agent/schema。',
      '生成类任务用 POST /api/agent/run，body 形如 {"endpoint":"text2video","params":{...},"wait":true}，返回 state 与 creations[].url。',
      '不要自己拼 Authorization，服务端会注入。失败先看 status 与 errCode，不要盲目重试。',
    ].join('\n');

    return `
      <div class="guide-sec">
        <div class="ag-status ${dot}">
          <span class="ag-dot"></span>
          <span class="ag-status-text">${esc(label)}</span>
          <span class="ag-status-url">${esc(base)}/api/agent</span>
        </div>
        ${a.error ? `<p class="ag-err">${esc(a.error)}</p>` : ''}
        <p class="gd-lead">这组接口只监听 <code>127.0.0.1</code>，Agent、脚本、MCP 客户端都能直接调；网页里配的 Key 不会自动外泄，需要点下方按钮显式同步。</p>
      </div>

      <div class="guide-sec">
        <h3>三步接入</h3>
        <div class="ag-block">
          <div class="ag-block-head"><span><b>1</b> 看能用哪些接口</span><button class="mini-btn" data-guide-copy type="button">复制</button></div>
          <pre>curl ${base}/api/agent/endpoints</pre>
        </div>
        <div class="ag-block">
          <div class="ag-block-head"><span><b>2</b> 给 Agent 一套 Key（也可以点下面的同步按钮）</span><button class="mini-btn" data-guide-copy type="button">复制</button></div>
          <pre>curl -X POST ${base}/api/agent/configs \\
  -H 'Content-Type: application/json' \\
  -d '{"name":"默认","apiKey":"YOUR_API_KEY"}'</pre>
        </div>
        <div class="ag-block">
          <div class="ag-block-head"><span><b>3</b> 创建任务并等结果</span><button class="mini-btn" data-guide-copy type="button">复制</button></div>
          <pre>curl -X POST ${base}/api/agent/run \\
  -H 'Content-Type: application/json' \\
  -d '{"endpoint":"text2video","params":{"model":"viduq2","prompt":"窗台上的橘猫"}}'</pre>
        </div>
      </div>

      <div class="guide-sec">
        <h3>丢给 AI 的接入说明</h3>
        <div class="ag-block prompt">
          <div class="ag-block-head"><span>直接贴进对话即可</span><button class="mini-btn" data-guide-copy type="button">复制</button></div>
          <pre>${esc(prompt)}</pre>
        </div>
        <div class="gd-row">
          <a class="mini-btn" href="${AGENT_ROOT}" target="_blank" rel="noopener">打开能力清单</a>
          <a class="mini-btn" href="AGENT.md" target="_blank" rel="noopener">完整协议 AGENT.md</a>
          <button class="mini-btn" data-agent-refresh type="button">重新同步接口</button>
        </div>
      </div>

      <div class="guide-sec">
        <h3>Agent 可用的配置<span class="gd-count">${a.configs.length}</span></h3>
        <div class="ag-cfgs">${cfgList}</div>
        <div class="gd-row">
          <button class="primary-btn sm" data-agent-sync type="button">把当前配置同步给 Agent</button>
          <button class="mini-btn" data-agent-reload type="button">刷新</button>
        </div>
        <p class="gd-fine">Key 以明文存放在本机 <code>agent/configs.json</code>（仅当前用户可读），删除即从该文件移除。</p>
      </div>

      <div class="guide-sec">
        <h3>端点一览</h3>
        <table class="ag-table">
          <thead><tr><th>方法</th><th>路径</th><th>用途</th></tr></thead>
          <tbody>
            ${[
              ['GET', '/api/agent', '能力清单与示例'],
              ['GET', '/api/agent/endpoints', '接口目录与必填项'],
              ['GET', '/api/agent/schema', '完整字段 schema'],
              ['GET', '/api/agent/configs', '列出配置（Key 脱敏）'],
              ['POST', '/api/agent/configs', '新增 / 更新配置'],
              ['DELETE', '/api/agent/configs?id=', '删除配置'],
              ['POST', '/api/agent/call', '调用一次接口'],
              ['POST', '/api/agent/task', '轮询一次任务'],
              ['POST', '/api/agent/run', '创建并等待终态'],
              ['GET', '/api/agent/logs', '最近 50 条调用'],
            ].map(([m, p, d]) => `<tr><td><span class="method-badge ${m.toLowerCase()}">${m}</span></td><td><code>${esc(p)}</code></td><td>${esc(d)}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  }

  /* ------------------------------ 启动 ------------------------------ */
  // 手机浏览器地址栏跟随主题色
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#f6f7f9' : '#0b0b0e');
    syncThemeSeg();
  }

  function init() {
    const theme = localStorage.getItem(STORE.theme);
    applyTheme(theme === 'light' ? 'light' : 'dark');

    loadState();
    renderConfigs();
    renderChip();
    renderEndpointNav();
    renderForm();
    renderRequestTab();
    renderResponse();
    renderHistory();
    bindEvents();
    if (state.endpointId === 's3-live-create' || state.endpointId === 's3-component-create') loadAvatarOptions();
    // 把接口定义同步给本地 Agent 接口（失败不影响使用）
    setTimeout(syncAgentSchema, 400);

    if (!state.configs.length) {
      setTimeout(() => toast('先新增一套 API 配置，再开始调试', 'warn'), 600);
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
