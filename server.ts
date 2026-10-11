import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import { getGeminiClientOptions } from "./src/utils/gemini-config";
import { parseFunctionAnalysisMaxDepth } from "./src/utils/analysis-config";
import { normalizeFunctionModules } from "./src/utils/functionModules";
import { CORE_SUBFUNCTION_RULES, QUALIFIED_METHOD_RULES } from "./src/utils/subFunctionPrompt";

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();

  app.use(express.json({ limit: "10mb" }));

  // Health check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  app.get("/api/analysis-config", (_req, res) => {
    res.json({
      functionAnalysisMaxDepth: parseFunctionAnalysisMaxDepth(
        process.env.FUNCTION_ANALYSIS_MAX_DEPTH
      ),
    });
  });

  app.post("/api/locate-function-candidates", async (req, res) => {
    try {
      const { functionName, parentFilePath, primaryLanguage, projectFiles } = req.body;
      if (
        typeof functionName !== "string" ||
        !functionName.trim() ||
        typeof parentFilePath !== "string" ||
        !Array.isArray(projectFiles) ||
        projectFiles.length === 0
      ) {
        return res.status(400).json({ error: "缺少函数名、上级文件或项目文件清单。" });
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({ error: "GEMINI_API_KEY 未配置，无法定位函数文件。" });
      }

      const normalizedFiles = projectFiles.filter(
        (filePath: unknown): filePath is string => typeof filePath === "string" && filePath.length > 0
      );
      const prompt = `请根据项目代码文件路径清单，推断函数【${functionName}】最可能定义在哪些文件中。

主要语言: ${primaryLanguage || "未知"}
调用该函数的上级文件: ${parentFilePath}

项目代码文件完整清单:
${normalizedFiles.join("\n")}

只返回最可能的文件路径，按可能性从高到低排序，最多 12 个。优先考虑上级文件所在目录、相同扩展名、接口实现目录与常见源码目录。不要返回清单之外的路径。候选路径稍后还会通过正则表达式验证。`;
      const systemInstruction =
        "你是代码仓库导航专家。仅根据函数名、调用者文件和项目文件路径清单推断定义文件候选，不得声称候选已经验证。";
      const modelName = "gemini-3-flash-preview";
      const ai = new GoogleGenAI(getGeminiClientOptions(apiKey));
      const response = await ai.models.generateContent({
        model: modelName,
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              candidates: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "按可能性排序的项目内候选文件路径",
              },
            },
            required: ["candidates"],
          },
        },
      });
      const responseText = response.text;
      if (!responseText) throw new Error("AI 未返回候选文件");
      const parsed = JSON.parse(responseText.trim());
      const projectPathMap = new Map(
        normalizedFiles.map((filePath: string) => [
          filePath.replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase(),
          filePath,
        ])
      );
      const seen = new Set<string>();
      const candidates: string[] = [];
      for (const candidate of Array.isArray(parsed.candidates) ? parsed.candidates : []) {
        if (typeof candidate !== "string") continue;
        const key = candidate.replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase();
        const verifiedPath = projectPathMap.get(key);
        if (!verifiedPath || seen.has(key)) continue;
        seen.add(key);
        candidates.push(verifiedPath);
        if (candidates.length >= 12) break;
      }

      return res.json({
        success: true,
        candidates,
        aiRequest: { model: modelName, systemInstruction, prompt },
        aiResponse: {
          model: modelName,
          rawText: responseText,
          data: { candidates },
          usageMetadata: response.usageMetadata || null,
        },
      });
    } catch (err) {
      console.error("AI Function Location Error:", err);
      return res.status(500).json({
        error: err instanceof Error ? err.message : "AI 函数文件定位失败",
      });
    }
  });

  // AI Code Analysis Endpoint
  app.post("/api/analyze-repo", async (req, res) => {
    try {
      const { repoName, defaultBranch, codeFiles } = req.body;

      if (!repoName || !Array.isArray(codeFiles) || codeFiles.length === 0) {
        return res.status(400).json({
          error: "缺少必要的项目文件参数，代码文件列表不能为空。",
        });
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({
          error: "服务端未配置 GEMINI_API_KEY 环境变量，请在 AI Studio 设置中配置。",
        });
      }

      const ai = new GoogleGenAI(getGeminiClientOptions(apiKey));

      // Filter and sample files if list is extremely large
      const totalCount = codeFiles.length;
      let sampledFiles = codeFiles;
      if (totalCount > 600) {
        // Ensure root files and common entry candidates are preserved
        const rootAndKeyFiles = codeFiles.filter((f: string) => {
          const depth = f.split("/").length;
          const lower = f.toLowerCase();
          return (
            depth <= 2 ||
            lower.includes("main") ||
            lower.includes("index") ||
            lower.includes("app") ||
            lower.includes("server") ||
            lower.includes("config") ||
            lower.includes("package") ||
            lower.includes("cargo") ||
            lower.includes("cmake") ||
            lower.includes("make")
          );
        });
        const remaining = codeFiles.filter((f: string) => !rootAndKeyFiles.includes(f));
        sampledFiles = [...rootAndKeyFiles, ...remaining.slice(0, 600 - rootAndKeyFiles.length)];
      }

      const prompt = `请分析以下 GitHub 项目的代码文件结构（已过滤掉图片、音视频、二进制等非代码文件）：
项目名称: ${repoName}
默认分支: ${defaultBranch || "main"}
代码文件总数: ${totalCount}
代码文件路径清单 (前 ${sampledFiles.length} 项):
${sampledFiles.join("\n")}

请根据上述代码文件列表与目录组织结构，按要求返回结构化 JSON：
1. 识别该项目的主要编程语言 (primaryLanguage) 与涉及的辅助编程语言 (secondaryLanguages)；
2. 提炼出核心技术栈标签列表 (techStack)，包括框架、构建工具、组件库、数据库、系统依赖等，并注明分类与用途简析；
3. 准确找出该项目最可能的主入口代码文件 (entryFiles)，例如 C/C++ 项目包含 main 函数的文件 (main.c, src/main.cpp)、Node/TypeScript 项目的入口 (src/main.tsx, server.ts, src/index.ts)、Go 语言的入口 (cmd/main.go) 等，并写明判定理由与置信度；
4. 给出项目类型概述 (projectType) 与架构模块特点总结 (architectureSummary)。`;

      const response = await ai.models.generateContent({
        model: "gemini-3.8-flash",
        contents: prompt,
        config: {
          systemInstruction:
            "你是一位资深的高级软件架构师与代码分析专家。你的职责是根据提供的代码文件路径树，精确判断项目的主编程语言、技术栈生态、系统主入口文件及架构模式。所有文字说明、分析理由与总结必须使用地道规范的中文。",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              primaryLanguage: {
                type: Type.STRING,
                description: "项目主要编程语言，如 TypeScript, C, Python, Go, Java, Rust 等",
              },
              secondaryLanguages: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "其他涉及的辅助编程语言列表",
              },
              techStack: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: {
                      type: Type.STRING,
                      description: "技术栈或工具名称，例如 React, Vite, Express, Tailwind CSS, CMake 等",
                    },
                    category: {
                      type: Type.STRING,
                      description: "技术栈分类，如：前端框架、构建工具、后端服务、样式UI、数据库、包管理等",
                    },
                    description: {
                      type: Type.STRING,
                      description: "简要说明该技术在项目中的作用",
                    },
                  },
                  required: ["name", "category"],
                },
                description: "技术栈标签列表",
              },
              entryFiles: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    path: {
                      type: Type.STRING,
                      description: "可能的主入口文件路径，如 src/main.tsx, server.ts, main.c",
                    },
                    reason: {
                      type: Type.STRING,
                      description: "判定为主入口文件的具体理由",
                    },
                    confidence: {
                      type: Type.STRING,
                      description: "置信度：high, medium, low",
                    },
                  },
                  required: ["path", "reason", "confidence"],
                },
                description: "可能的主入口文件列表",
              },
              projectType: {
                type: Type.STRING,
                description: "项目架构类型概述，例如：单页前端应用 (SPA)、C/C++系统工具、全栈 Web 应用等",
              },
              architectureSummary: {
                type: Type.STRING,
                description: "基于代码文件结构提炼的项目技术架构中文分析总结",
              },
            },
            required: [
              "primaryLanguage",
              "secondaryLanguages",
              "techStack",
              "entryFiles",
              "projectType",
              "architectureSummary",
            ],
          },
        },
      });

      const responseText = response.text;
      if (!responseText) {
        throw new Error("AI 未返回分析内容");
      }

      const resultJson = JSON.parse(responseText.trim());

      const requestPayload = {
        model: "gemini-3.8-flash",
        systemInstruction:
          "你是一位资深的高级软件架构师与代码分析专家。你的职责是根据提供的代码文件路径树，精确判断项目的主编程语言、技术栈生态、系统主入口文件及架构模式。所有文字说明、分析理由与总结必须使用地道规范的中文。",
        prompt: prompt,
        projectInfo: {
          repoName,
          defaultBranch: defaultBranch || "main",
          totalCodeFilesCount: totalCount,
          sampledFilesCount: sampledFiles.length,
        },
        responseMimeType: "application/json",
      };

      const responsePayload = {
        model: "gemini-3.8-flash",
        rawText: responseText,
        data: resultJson,
        usageMetadata: response.usageMetadata || null,
      };

      return res.json({
        success: true,
        data: resultJson,
        aiRequest: requestPayload,
        aiResponse: responsePayload,
      });
    } catch (err) {
      console.error("AI Analysis Error:", err);
      return res.status(500).json({
        error: err instanceof Error ? err.message : "AI 分析项目失败",
      });
    }
  });

  // AI Entry File Verification Endpoint
  app.post("/api/verify-entry-file", async (req, res) => {
    try {
      const {
        repoUrl,
        description,
        primaryLanguage,
        filePath,
        fileContent,
        totalLines,
        isTruncated,
      } = req.body;

      if (!filePath || typeof fileContent !== "string") {
        return res.status(400).json({
          error: "缺少待研判的文件路径或文件内容。",
        });
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({
          error: "服务端未配置 GEMINI_API_KEY 环境变量，请在 AI Studio 设置中配置。",
        });
      }

      const ai = new GoogleGenAI(getGeminiClientOptions(apiKey));

      const prompt = `请对以下代码文件进行深度技术研判，分析该文件是否是当前 GitHub 项目的【真实主入口文件】（如主执行程序入口、main 函数入口、根组件/渲染挂载入口、CLI 命令入口、微服务启动文件等）。

【项目背景信息】:
- GitHub 地址: ${repoUrl || "未提供"}
- 项目简介: ${description || "暂无简介"}
- 主要编程语言: ${primaryLanguage || "未指定"}
- 待研判文件路径: ${filePath}
- 文件总行数: ${totalLines || "未知"}${isTruncated ? "（文件超过4000行，已按要求截取前2000行与后2000行，中间部分已省略）" : "（全部读取，未超过4000行）"}

【待研判代码文件内容】:
\`\`\`
${fileContent}
\`\`\`

请仔细分析该文件中的逻辑（如是否有 main 函数、执行引导代码、listen 监听、createRoot/render、初始化配置等），按以下要求以结构化 JSON 格式返回研判结果：
1. isEntry (boolean): 该文件是否为当前项目的真实主入口文件 (true / false)；
2. confidence (string): 判定置信度，只能是 "high"、"medium"、"low" 之一；
3. entryType (string): 入口类型或文件定位（如："前端挂载入口", "main函数入口", "CLI入口", "服务端监听入口", "核心库导出入口", "非入口/普通模块" 等）；
4. reason (string): 详实的研判理由（必须使用地道规范的中文），具体指出该文件中的关键代码实现或结构特征为何证明/否定它是入口；
5. keySymbols (array of string): 识别到的关键入口特征标识或函数名列表。`;

      const systemInstruction =
        "你是一位严谨资深的代码架构师与源码研判专家。你的职责是依据项目语言生态与工程规范，深度研判给定的文件是否是该开源项目的真实主入口文件。必须给出明确的是非判定(isEntry: true/false)与具体理由。所有文本说明必须使用地道规范的中文。";

      const modelName = "gemini-3-flash-preview";

      const response = await ai.models.generateContent({
        model: modelName,
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isEntry: {
                type: Type.BOOLEAN,
                description: "该文件是否为该项目的真实主入口文件",
              },
              confidence: {
                type: Type.STRING,
                description: "研判置信度：high, medium, low",
              },
              entryType: {
                type: Type.STRING,
                description: "入口类别或定位描述",
              },
              reason: {
                type: Type.STRING,
                description: "详细中文研判理由",
              },
              keySymbols: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "识别出的关键代码标识、函数或指令列表",
              },
            },
            required: ["isEntry", "confidence", "entryType", "reason", "keySymbols"],
          },
        },
      });

      const responseText = response.text;
      if (!responseText) {
        throw new Error("AI 未返回入口研判内容");
      }

      const resultJson = JSON.parse(responseText.trim());

      const requestPayload = {
        model: modelName,
        systemInstruction,
        prompt,
        fileMeta: {
          filePath,
          totalLines,
          isTruncated,
          repoUrl,
          primaryLanguage,
        },
        responseMimeType: "application/json",
      };

      const responsePayload = {
        model: modelName,
        rawText: responseText,
        data: resultJson,
        usageMetadata: response.usageMetadata || null,
      };

      return res.json({
        success: true,
        data: {
          filePath,
          isEntry: Boolean(resultJson.isEntry),
          confidence: resultJson.confidence || "medium",
          entryType: resultJson.entryType || "普通模块",
          reason: resultJson.reason || "未提供理由",
          keySymbols: Array.isArray(resultJson.keySymbols) ? resultJson.keySymbols : [],
          totalLines,
          isTruncated,
        },
        aiRequest: requestPayload,
        aiResponse: responsePayload,
      });
    } catch (err) {
      console.error("AI Entry Verification Error:", err);
      return res.status(500).json({
        error: err instanceof Error ? err.message : "AI 入口研判失败",
      });
    }
  });

  // 3. Sub-Function Call Hierarchy Analysis API (关键子函数识别与全景拓扑研判)
  app.post("/api/analyze-sub-functions", async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({
          error: "GEMINI_API_KEY 未配置，无法调用 AI 模型",
        });
      }

      const {
        repoUrl,
        description,
        primaryLanguage,
        parentFunction,
        filePath,
        fileContent,
        projectFiles,
      } = req.body;

      if (!filePath || !fileContent) {
        return res.status(400).json({
          error: "缺少必需的参数：filePath 与 fileContent",
        });
      }

      const ai = new GoogleGenAI(getGeminiClientOptions(apiKey));

      // Truncate file list if overly long for prompt efficiency
      const sampleFiles = Array.isArray(projectFiles)
        ? projectFiles.slice(0, 150).join("\n")
        : "";

      const parentName =
        (typeof parentFunction === "object" && parentFunction?.name) ||
        parentFunction ||
        "main";

      const prompt = `你是一位顶尖的代码静态分析专家和软件逆向工程架构师。
当前已经定位到开源项目中的目标函数【${parentName}】及其代码片段。
请只分析该函数片段中直接调用的关键子函数，不要把片段之外推测的调用作为结果。

【项目上下文】:
- GitHub 地址: ${repoUrl || "未提供"}
- 项目简介: ${description || "暂无简介"}
- 主要编程语言: ${primaryLanguage || "未指定"}
- 当前文件路径: ${filePath}
- 目标父函数: ${parentName}

【项目部分代码文件列表（供推测子函数可能定义在哪个文件中）】:
${sampleFiles || "暂无可用文件列表，请根据通用工程模块命名规则推测"}

【已定位的目标函数代码片段】:
\`\`\`
${fileContent}
\`\`\`

【分析研判要求】:
${CORE_SUBFUNCTION_RULES}

${QUALIFIED_METHOD_RULES}

1. 从函数【${parentName}】中，根据项目的业务目标与核心逻辑，研判其调用的关键子函数（过滤掉无实际分析价值的极简辅助操作，数量严格控制在 0 到 20 个之间）。
2. 对于每一个识别出的子函数：
   - name: 子函数名称（如 function1, init_config, create_server）；
   - filePath: 该子函数大概率定义在哪个文件中（请结合给出的项目文件列表进行最精准推断；若在当前文件，则填写当前文件路径）；
   - description: 简要但精准的中文功能介绍（说明该函数做什么）；
   - drillDownRecommendation: 研判该子函数是否值得进一步下钻分析：
       * 1: 需要进一步下钻分析（属于项目独有核心算法、关键协议流程、核心调度等）；
       * 0: 不确定；
       * -1: 不需要进一步下钻分析（如标准库函数、基础打印日志、标准异常退出、普通数据getter等）；
   - drillDownReason: 给出评定该下钻建议的清晰中文理由；
   - invocationLocation: 在父函数中的大致调用位置或所属流程阶段。
3. 请以规范 JSON 结构输出。必须严格按照指定 JSON Schema 返回。所有描述使用清晰规范的中文。`;

      const systemInstruction =
        `你是一位严谨的代码架构与函数调用拓扑分析专家。只分析给定函数源码中推动核心功能流程的关键项目函数，数量不超过20个。${CORE_SUBFUNCTION_RULES} ${QUALIFIED_METHOD_RULES} 结合项目文件目录精准推测其定义文件，并研判是否值得进一步下钻（1: 需要下钻, 0: 不确定, -1: 不需要下钻）。必须输出符合规范的纯结构化 JSON。`;

      const modelName = "gemini-3-flash-preview";

      const response = await ai.models.generateContent({
        model: modelName,
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              parentFunction: {
                type: Type.OBJECT,
                properties: {
                  name: {
                    type: Type.STRING,
                    description: "父函数/入口函数名称",
                  },
                  filePath: {
                    type: Type.STRING,
                    description: "父函数所在文件路径",
                  },
                  description: {
                    type: Type.STRING,
                    description: "父函数核心功能简述",
                  },
                },
                required: ["name", "filePath", "description"],
              },
              subFunctions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: {
                      type: Type.STRING,
                      description: "核心子函数名称；面向对象方法必须包含类名（C++ 为 ClassName::method，其他语言为 ClassName.method）",
                    },
                    filePath: {
                      type: Type.STRING,
                      description: "子函数可能所在的文件路径",
                    },
                    description: {
                      type: Type.STRING,
                      description: "子函数中文功能简述",
                    },
                    drillDownRecommendation: {
                      type: Type.INTEGER,
                      description: "是否值得进一步下钻分析: -1(不需要), 0(不确定), 1(需要进一步下钻分析)",
                    },
                    drillDownReason: {
                      type: Type.STRING,
                      description: "下钻研判理由",
                    },
                    invocationLocation: {
                      type: Type.STRING,
                      description: "调用位置或业务阶段",
                    },
                  },
                  required: [
                    "name",
                    "filePath",
                    "description",
                    "drillDownRecommendation",
                    "drillDownReason",
                  ],
                },
                description: "识别出的关键子函数列表，不超过20个",
              },
              summary: {
                type: Type.STRING,
                description: "本次调用拓扑全景架构分析总结",
              },
            },
            required: ["parentFunction", "subFunctions"],
          },
        },
      });

      const responseText = response.text;
      if (!responseText) {
        throw new Error("AI 未返回子函数拓扑分析内容");
      }

      const resultJson = JSON.parse(responseText.trim());

      // Format and ensure IDs and constraints
      const rawSubFunctions = Array.isArray(resultJson.subFunctions)
        ? resultJson.subFunctions.slice(0, 20)
        : [];

      const formattedSubFunctions = rawSubFunctions.map((fn: any, idx: number) => ({
        id: `fn-${idx + 1}-${fn.name?.replace(/[^a-zA-Z0-9_-]/g, '_') || idx}`,
        name: fn.name || `sub_function_${idx + 1}`,
        filePath: fn.filePath || filePath,
        description: fn.description || "暂无函数描述",
        drillDownRecommendation:
          fn.drillDownRecommendation === 1
            ? 1
            : fn.drillDownRecommendation === -1
            ? -1
            : 0,
        drillDownReason: fn.drillDownReason || "无特定理由说明",
        invocationLocation: fn.invocationLocation || "",
        status: "idle",
        children: [],
      }));

      const finalParent = {
        name: resultJson.parentFunction?.name || parentName,
        filePath: resultJson.parentFunction?.filePath || filePath,
        description: resultJson.parentFunction?.description || "项目核心主入口函数",
      };

      const requestPayload = {
        model: modelName,
        systemInstruction,
        prompt,
        meta: {
          filePath,
          parentName,
          repoUrl,
          primaryLanguage,
        },
        responseMimeType: "application/json",
      };

      const responsePayload = {
        model: modelName,
        rawText: responseText,
        data: {
          parentFunction: finalParent,
          subFunctions: formattedSubFunctions,
          summary: resultJson.summary || "",
        },
        usageMetadata: response.usageMetadata || null,
      };

      return res.json({
        success: true,
        data: {
          parentFunction: finalParent,
          subFunctions: formattedSubFunctions,
          summary: resultJson.summary || "",
        },
        aiRequest: requestPayload,
        aiResponse: responsePayload,
      });
    } catch (err) {
      console.error("AI Sub-Function Analysis Error:", err);
      return res.status(500).json({
        error: err instanceof Error ? err.message : "AI 子函数识别失败",
      });
    }
  });

  // Vite middleware for development
  app.post("/api/analyze-function-modules", async (req, res) => {
    try {
      const { repoUrl, description, primaryLanguage, techStack, nodes } = req.body;
      if (!Array.isArray(nodes) || nodes.length === 0) {
        return res.status(400).json({ error: "缂哄皯鍑芥暟鑺傜偣淇℃伅" });
      }
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) return res.status(500).json({ error: "GEMINI_API_KEY 未配置" });
      const boundedNodes = nodes.map((node: any) => ({
        id: String(node.id || ""), name: String(node.name || ""),
        description: String(node.description || ""), filePath: String(node.filePath || ""),
      }));
      const prompt = `请对项目全景函数节点进行功能模块划分。
项目地址: ${repoUrl || "未知"}
项目简介: ${description || "暂无"}
主要语言: ${primaryLanguage || "未知"}
技术栈: ${JSON.stringify(techStack || [])}
函数节点(JSON): ${JSON.stringify(boundedNodes)}
要求：划分不超过10个模块；每个节点必须且只能归属一个模块；模块应按业务/技术职责命名，避免按文件名简单分组；返回所有模块及其 nodeIds。`;
      const systemInstruction = "你是软件架构分析专家。只输出符合 JSON Schema 的 JSON，使用中文描述。颜色使用给定调色板中的十六进制颜色。";
      const modelName = "gemini-3-flash-preview";
      const ai = new GoogleGenAI(getGeminiClientOptions(apiKey));
      const response = await ai.models.generateContent({
        model: modelName, contents: prompt,
        config: {
          systemInstruction, responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: { modules: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: {
              id: { type: Type.STRING }, name: { type: Type.STRING }, description: { type: Type.STRING },
              color: { type: Type.STRING }, nodeIds: { type: Type.ARRAY, items: { type: Type.STRING } },
            }, required: ["id", "name", "description", "color", "nodeIds"] } } },
            required: ["modules"],
          },
        },
      });
      const responseText = response.text;
      if (!responseText) throw new Error("AI 未返回模块分析结果");
      const parsed = JSON.parse(responseText.trim());
      const modules = normalizeFunctionModules(parsed.modules, boundedNodes.map((node: any) => node.id));
      if (modules.length === 0) throw new Error("AI 未返回有效功能模块");
      return res.json({ success: true, data: { modules }, aiRequest: { model: modelName, systemInstruction, prompt }, aiResponse: { model: modelName, rawText: responseText, data: { modules }, usageMetadata: response.usageMetadata || null } });
    } catch (err) {
      console.error("AI Function Module Error:", err);
      return res.status(500).json({ error: err instanceof Error ? err.message : "AI 功能模块分析失败" });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
