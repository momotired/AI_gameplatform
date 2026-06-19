export const LOCALE_COOKIE = "gameforge_locale";
export const locales = ["en", "zh"] as const;

export type Locale = (typeof locales)[number];

export type Dictionary = {
  nav: Record<"home" | "create" | "myGames" | "checking" | "signedIn" | "guest" | "login" | "register" | "logout" | "loggingOut" | "language", string>;
  login: Record<"title" | "newUser" | "register" | "github" | "google" | "emailDivider" | "email" | "password" | "submit" | "submitting" | "loading" | "failed" | "googleNotImplemented" | "githubNotConfigured" | "invalidState" | "oauthFailed", string>;
  register: Record<"title" | "existing" | "login" | "nickname" | "email" | "password" | "confirmPassword" | "submit" | "submitting" | "nicknameRequired" | "emailInvalid" | "passwordShort" | "passwordMismatch" | "failed", string>;
  home: {
    badge: string;
    title: string;
    subtitle: string;
    startCreating: string;
    myGames: string;
    steps: string[];
    publishedGames: string;
    publishedSubtitle: string;
    noGames: string;
  };
  filters: Record<"search" | "searchPlaceholder" | "tag" | "tagPlaceholder" | "genre" | "style" | "all" | "filter", string>;
  gameCard: Record<"createdFromPrompt" | "plays" | "details" | "play", string>;
  create: Record<"title" | "subtitle" | "gameTitle" | "gameTitlePlaceholder" | "prompt" | "promptPlaceholder" | "genre" | "style" | "assets" | "assetHelp" | "chooseFiles" | "clearFiles" | "submit" | "submitting" | "failed", string>;
  myGames: Record<"title" | "subtitlePrefix", string>;
};

export function normalizeLocale(value: unknown): Locale {
  return value === "zh" ? "zh" : "en";
}

export const dictionaries: Record<Locale, Dictionary> = {
  en: {
    nav: {
      home: "Home",
      create: "Create",
      myGames: "My Games",
      checking: "Checking session",
      signedIn: "Signed in",
      guest: "Guest",
      login: "Login",
      register: "Register",
      logout: "Logout",
      loggingOut: "Logging out...",
      language: "中文",
    },
    login: {
      title: "Login",
      newUser: "New to GameForge AI?",
      register: "Register",
      github: "Continue with GitHub",
      google: "Continue with Google",
      emailDivider: "or email",
      email: "Email",
      password: "Password",
      submit: "Login",
      submitting: "Logging in...",
      loading: "Loading login form...",
      failed: "Failed to log in.",
      googleNotImplemented: "Google login is not implemented yet.",
      githubNotConfigured: "GitHub OAuth is not configured.",
      invalidState: "GitHub login state is invalid or expired. Please try again.",
      oauthFailed: "GitHub login failed",
    },
    register: {
      title: "Create your account",
      existing: "Already have an account?",
      login: "Login",
      nickname: "Nickname",
      email: "Email",
      password: "Password",
      confirmPassword: "Confirm password",
      submit: "Create account",
      submitting: "Creating account...",
      nicknameRequired: "Nickname is required.",
      emailInvalid: "Please enter a valid email address.",
      passwordShort: "Password must be at least 6 characters.",
      passwordMismatch: "Passwords do not match.",
      failed: "Failed to register.",
    },
    home: {
      badge: "AI Native game platform MVP",
      title: "Create and play AI-generated mini games",
      subtitle: "Turn your idea into a playable web game.",
      startCreating: "Start creating",
      myGames: "My Games",
      steps: ["Prompt", "Generate", "Publish", "Play"],
      publishedGames: "Published games",
      publishedSubtitle: "Playable demos and placeholders from the community.",
      noGames: "No published games yet.",
    },
    filters: {
      search: "Search",
      searchPlaceholder: "Title or description",
      tag: "Tag",
      tagPlaceholder: "generated, arcade...",
      genre: "Genre",
      style: "Style",
      all: "All",
      filter: "Filter",
    },
    gameCard: {
      createdFromPrompt: "Created from prompt",
      plays: "plays",
      details: "Details",
      play: "Play",
    },
    create: {
      title: "Create a new AI game",
      subtitle: "Describe a static web mini game and generate a draft bundle.",
      gameTitle: "Game title",
      gameTitlePlaceholder: "Cosmic Runner",
      prompt: "Game idea prompt",
      promptPlaceholder: "Describe the mini game you want to create.",
      genre: "Genre",
      style: "Style",
      assets: "Reference assets",
      assetHelp: "Upload images, video, audio, zip files, or other references. Images, audio, and video are analyzed before generation.",
      chooseFiles: "Choose files",
      clearFiles: "Clear files",
      submit: "Generate Game",
      submitting: "Creating task...",
      failed: "Failed to create generation task.",
    },
    myGames: {
      title: "My Games",
      subtitlePrefix: "Manage drafts and published games created by",
    },
  },
  zh: {
    nav: {
      home: "首页",
      create: "创建",
      myGames: "我的游戏",
      checking: "检查登录状态",
      signedIn: "已登录",
      guest: "游客",
      login: "登录",
      register: "注册",
      logout: "退出登录",
      loggingOut: "退出中...",
      language: "EN",
    },
    login: {
      title: "登录",
      newUser: "还没有 GameForge AI 账号？",
      register: "注册",
      github: "使用 GitHub 继续",
      google: "使用 Google 继续",
      emailDivider: "或使用邮箱",
      email: "邮箱",
      password: "密码",
      submit: "登录",
      submitting: "登录中...",
      loading: "正在加载登录表单...",
      failed: "登录失败。",
      googleNotImplemented: "Google 登录暂未开发。",
      githubNotConfigured: "GitHub OAuth 尚未配置。",
      invalidState: "GitHub 登录状态无效或已过期，请重试。",
      oauthFailed: "GitHub 登录失败",
    },
    register: {
      title: "创建账号",
      existing: "已有账号？",
      login: "登录",
      nickname: "昵称",
      email: "邮箱",
      password: "密码",
      confirmPassword: "确认密码",
      submit: "创建账号",
      submitting: "创建中...",
      nicknameRequired: "请输入昵称。",
      emailInvalid: "请输入有效邮箱地址。",
      passwordShort: "密码至少需要 6 位。",
      passwordMismatch: "两次输入的密码不一致。",
      failed: "注册失败。",
    },
    home: {
      badge: "AI Native 游戏平台 MVP",
      title: "创建并游玩 AI 生成小游戏",
      subtitle: "把你的创意变成可玩的网页游戏。",
      startCreating: "开始创建",
      myGames: "我的游戏",
      steps: ["输入创意", "生成", "发布", "游玩"],
      publishedGames: "已发布游戏",
      publishedSubtitle: "来自社区的可玩 Demo 和游戏作品。",
      noGames: "还没有已发布游戏。",
    },
    filters: {
      search: "搜索",
      searchPlaceholder: "标题或简介",
      tag: "标签",
      tagPlaceholder: "generated, arcade...",
      genre: "类型",
      style: "风格",
      all: "全部",
      filter: "筛选",
    },
    gameCard: {
      createdFromPrompt: "由提示词创建",
      plays: "次游玩",
      details: "详情",
      play: "游玩",
    },
    create: {
      title: "创建新的 AI 游戏",
      subtitle: "描述一个静态网页小游戏，并生成 draft 游戏包。",
      gameTitle: "游戏标题",
      gameTitlePlaceholder: "Cosmic Runner",
      prompt: "游戏创意 Prompt",
      promptPlaceholder: "描述你想创建的小游戏。",
      genre: "类型",
      style: "风格",
      assets: "参考素材",
      assetHelp: "上传图片、视频、音频、zip 或其他参考文件。图片、音频和视频会在生成前分析。",
      chooseFiles: "选择文件",
      clearFiles: "清空文件",
      submit: "生成游戏",
      submitting: "创建任务中...",
      failed: "创建生成任务失败。",
    },
    myGames: {
      title: "我的游戏",
      subtitlePrefix: "管理由该账号创建的草稿和已发布游戏：",
    },
  },
};
