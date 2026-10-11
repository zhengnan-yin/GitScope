export const CORE_SUBFUNCTION_RULES = `
【核心调用筛选规则】
- 只返回直接推动项目核心功能流程的项目内函数调用，例如关键业务状态变更、控制流程、核心算法、协议处理、持久化和外部系统交互。
- 常规数据结构操作、集合增删查、字符串拼接/查找/格式化、日志输出、简单 getter/setter、类型转换、序列化包装及标准库调用不得返回。
- 宁可少而准确，不要为了凑数量返回辅助性调用；没有符合条件的核心调用时允许返回 0 个。
`.trim();

export const QUALIFIED_METHOD_RULES = `
【面向对象方法命名规则】
- 面向对象语言中的方法名称必须包含所属类名，禁止只返回短方法名。
- C++ 使用 ClassName::method；Java、C#、TypeScript/JavaScript、PHP、Ruby、Swift 等使用 ClassName.method。
- 普通自由函数或模块级函数保持源码中的函数名。
`.trim();
