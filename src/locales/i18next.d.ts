import "i18next";

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "translation";
    // 用宽松的资源类型：严格 typeof translation 会让新增文案键后
    // t() 的返回类型递归过深，触发 TS2589 并污染调用处的 JSX 类型检查。
    // 文案完整性由测试与各处的 defaultValue 兜底。
    resources: {
      translation: Record<string, unknown>;
    };
  }
}
