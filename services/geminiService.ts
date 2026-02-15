
import { GoogleGenAI, Type } from "@google/genai";
import { ColorTheme, GeneratedContent, SupplementaryInfo } from '../types';

const API_KEY = process.env.API_KEY;

if (!API_KEY) {
  throw new Error("API_KEY environment variable is not set.");
}

const ai = new GoogleGenAI({ apiKey: API_KEY });

const responseSchema = {
    type: Type.OBJECT,
    properties: {
        blogPostHtml: {
            type: Type.STRING,
            description: "The full HTML content. NO MARKDOWN SYMBOLS (#, ##, ###, **, -, *). Use <h1>, <h2>, <h3>, <p>, <ul>, <li>, <b> only."
        },
        supplementaryInfo: {
            type: Type.OBJECT,
            properties: {
                keywords: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: "10 SEO keywords."
                },
                imagePrompt: {
                    type: Type.STRING,
                    description: "English prompt for the featured image."
                },
                altText: {
                    type: Type.STRING,
                    description: "Korean alt text for the featured image."
                },
                seoTitles: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: "5 SEO title suggestions."
                },
                subImagePrompts: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            prompt: { type: Type.STRING },
                            altText: { type: Type.STRING }
                        },
                        required: ["prompt", "altText"]
                    },
                    description: "Must provide exactly 3 sub-image prompts for the body."
                }
            },
            required: ["keywords", "imagePrompt", "altText", "seoTitles", "subImagePrompts"]
        },
        socialMediaPosts: {
            type: Type.OBJECT,
            properties: {
                threads: { type: Type.STRING },
                instagram: { type: Type.STRING },
                facebook: { type: Type.STRING },
                x: { type: Type.STRING }
            },
            required: ["threads", "instagram", "facebook", "x"]
        }
    },
    required: ["blogPostHtml", "supplementaryInfo", "socialMediaPosts"]
};

const regenerationResponseSchema = {
    type: Type.OBJECT,
    properties: {
        blogPostHtml: {
            type: Type.STRING,
            description: "Revised HTML content. No markdown allowed."
        }
    },
    required: ["blogPostHtml"]
};

const getPrompt = (topic: string, theme: ColorTheme, interactiveElementIdea: string | null, rawContent: string | null, additionalRequest: string | null, currentDate: string): string => {
  const themeColors = JSON.stringify(theme.colors);
  
  let interactiveElementInstructions = '';
  if (interactiveElementIdea) {
    interactiveElementInstructions = `
    ### **중요**: 인터랙티브 요소
    - 본문 내에 "${interactiveElementIdea}" 아이디어를 구현한 HTML/JS 요소를 포함하세요.
    - 테마 색상(${themeColors})을 활용하여 디자인하세요.
    - 시작과 끝에 \`<!-- Interactive Element Start -->\`, \`<!-- Interactive Element End -->\` 주석을 추가하세요.
    `;
  }

  const instructions = `
    ### 전체 구조 및 디자인 지침 (필수 준수)
    - **분량 극대화**: 각 섹션의 내용을 **매우 길고 깊이 있게** 작성하세요. 각 단락은 **최소 6-7문장 이상**으로 구성하고, 필요하다면 한 섹션 내에 여러 개의 단락(\`<p>\`)을 사용하여 내용을 충분히 보강하세요. 정보의 밀도와 양을 대폭 늘려야 합니다.
    - **마크다운 절대 금지**: 모든 제목(H1, H2, H3), 강조(bold), 목록(list) 등에서 마크다운 기호(#, ##, ###, **, -, *)를 절대 사용하지 마세요. 오직 순수 HTML 태그와 인라인 CSS만 사용해야 합니다.
    - **제목 간격**: 제목과 제목 사이, 또는 제목과 본문 사이에는 충분한 여백(\`margin-bottom: 30px\`)을 두어 가독성을 높이세요.
    - **배경 제거**: 모든 제목에서 배경 박스나 그라데이션을 완전히 제거하세요.
    - **이모지 제거**: H1, H2, H3 제목에서 이모지를 제거하세요. (FAQ 제외)

    ### 1. 블로그 메인 제목 (H1)
    - **스타일**: 검정색, 800 굵기, 38px.
    - **코드**: \`<h1 style="font-size: 38px; font-weight: 800; color: #000000; margin: 20px 0 50px; line-height: 1.2; border: none; padding: 0;">제목</h1>\`

    ### 2. 주요 섹션 (H2) - 총 4개 섹션
    - **형식**: 반드시 **1. 2. 3. 4.** 의 넘버링을 붙여 4개의 섹션으로 나누어 작성하세요.
    - **스타일**: 상단에 3px 검정색 구분선(\`border-top: 3px solid #000000\`). 배경색 없음.
    - **코드**: \`<h2 style="font-size: 28px; font-weight: 800; color: #000000; margin: 70px 0 35px; padding-top: 35px; border-top: 3px solid #000000; display: block; width: 100%;">넘버링. 섹션 제목</h2>\`

    ### 3. 소섹션 (H3)
    - **코드**: \`<h3 style="font-size: 22px; font-weight: 800; color: #000000; margin: 45px 0 25px;">소제목</h3>\`

    ### 4. 자주 묻는 질문 (FAQ) - 총 4개 항목
    - **제목**: \`<h2 style="font-size: 28px; font-weight: 800; color: #000000; margin: 70px 0 30px; padding-top: 30px; border-top: 3px solid #000000;">💬 자주 묻는 질문 (FAQ)</h2>\`
    - **항목 스타일 (필수)**:
      - 질문(Q): \`<p style="font-size: 16px; font-weight: 700; color: #1a73e8; margin-top: 35px; margin-bottom: 10px;">Q. 질문 내용</p>\`
      - 답변(A): \`<p style="margin-bottom: 35px; color: #444; line-height: 1.7;">A. 답변 내용</p>\`
      - **중요**: 질문과 답변 사이에 충분한 여백을 두어 가독성을 높이세요.

    ### 5. 콜투액션 (CTA) 영역
    - 전체 **파란색(#1a73e8)** 텍스트.
    - **코드**: 
      \`<div style="padding: 50px 0; margin-top: 70px; text-align: center; border-top: 1px solid #eeeeee;">\`
      \`<p style="font-size: 26px; font-weight: 800; color: #1a73e8; margin-bottom: 12px;">여러분의 생각은 어떠신가요?</p>\`
      \`<p style="font-size: 16px; color: #1a73e8; margin: 0; font-weight: 500;">공감되셨다면 한 줄 댓글로 마음만 살짝 남겨주세요</p>\`
      \`</div>\`

    ### 기타 구성
    - **강조**: \`<b>\` 태그를 사용하여 주제색(\`${theme.colors.primary}\`)을 입히세요.
    - **목록**: \`<ul>\`, \`<li>\` 태그만 사용하고 마크다운 불렛 포인트(-) 기호 사용 금지.
  `;

  return `
    Create a professional, VERY LONG and DETAILED blog post about "${topic}" in Korean.
    Strictly follow:
    - 4 Sections (H2) with Numbering (1. 2. 3. 4.)
    - Each section must be long and highly informative (at least 6-7 sentences per paragraph).
    - 4 Images TOTAL (1 Featured + 3 Sub-images)
    - 4 FAQ items with Question(16px, BLUE) and Answer.
    - SPACING: Ensure a blank-line effect between headers and between FAQ items using margins.
    - NO Markdown. Use PURE HTML only.
    
    ${instructions}
    ${interactiveElementInstructions}
    Current Date: ${currentDate}.
  `;
};

const getRegenerationPrompt = (originalHtml: string, feedback: string, theme: ColorTheme, currentDate: string): string => {
    return `
        Revise the blog post: "${feedback}".
        Maintain all strict rules:
        1. 4 Sections (Numbering 1-4), 4 Images, 4 FAQ items.
        2. INCREASE CONTENT LENGTH: Make each paragraph longer and more detailed.
        3. NO Markdown (pure HTML only).
        4. FAQ Questions: 16px font size and BLUE (#1a73e8).
        5. SPACING: Ensure generous margins between titles and FAQ sets.
        Current date: ${currentDate}.
    `;
};

export const generateImage = async (prompt: string, aspectRatio: '16:9' | '1:1' = '16:9'): Promise<string | null> => {
    try {
        if (!prompt) return null;
        const imageResponse = await ai.models.generateImages({
            model: 'imagen-4.0-generate-001',
            prompt: prompt,
            config: { numberOfImages: 1, outputMimeType: 'image/jpeg', aspectRatio },
        });
        return imageResponse.generatedImages?.[0]?.image.imageBytes || null;
    } catch (error) {
        console.error("Error generating image:", error);
        return null;
    }
};

export const generateBlogPost = async (topic: string, theme: ColorTheme, shouldGenerateImage: boolean, shouldGenerateSubImages: boolean, interactiveElementIdea: string | null, rawContent: string | null, additionalRequest: string | null, aspectRatio: '16:9' | '1:1', currentDate: string): Promise<GeneratedContent> => {
  try {
    const prompt = getPrompt(topic, theme, interactiveElementIdea, rawContent, additionalRequest, currentDate);
    const contentResponse = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: responseSchema,
        },
    });

    const parsedJson = JSON.parse(contentResponse.text);
    
    let imageBase64: string | null = null;
    if (shouldGenerateImage) {
        imageBase64 = await generateImage(parsedJson.supplementaryInfo.imagePrompt, aspectRatio);
    }
    
    let subImages: { prompt: string; altText: string; base64: string | null }[] | null = null;
    if (parsedJson.supplementaryInfo.subImagePrompts?.length > 0) {
        const subImageBase64s = shouldGenerateSubImages
            ? await Promise.all(parsedJson.supplementaryInfo.subImagePrompts.map((p: any) => generateImage(p.prompt, '16:9')))
            : parsedJson.supplementaryInfo.subImagePrompts.map(() => null);

        subImages = parsedJson.supplementaryInfo.subImagePrompts.map((p: any, i: number) => ({
            ...p, base64: subImageBase64s[i]
        }));
    }

    return {
        blogPostHtml: parsedJson.blogPostHtml,
        supplementaryInfo: parsedJson.supplementaryInfo,
        imageBase64: imageBase64,
        subImages: subImages,
        socialMediaPosts: parsedJson.socialMediaPosts,
    };
  } catch (error) {
    console.error("Error generating blog post:", error);
    throw new Error("Failed to generate content.");
  }
};

export const regenerateBlogPostHtml = async (originalHtml: string, feedback: string, theme: ColorTheme, currentDate: string): Promise<string> => {
    try {
        const prompt = getRegenerationPrompt(originalHtml, feedback, theme, currentDate);
        const contentResponse = await ai.models.generateContent({
            model: "gemini-3-flash-preview",
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: regenerationResponseSchema,
            },
        });
        const parsedJson = JSON.parse(contentResponse.text);
        return parsedJson.blogPostHtml;
    } catch (error) {
        console.error("Error regenerating content:", error);
        throw new Error("Failed to regenerate content.");
    }
};

const topicSuggestionSchema = {
    type: Type.OBJECT,
    properties: {
        topics: {
            type: Type.ARRAY,
            items: { type: Type.STRING }
        }
    },
    required: ["topics"]
};

const generateTopics = async (prompt: string, useSearch: boolean = false): Promise<string[]> => {
    try {
        const config: any = {
            model: "gemini-3-flash-preview",
            contents: prompt,
            config: {
                temperature: 1.0,
            }
        };
        if (useSearch) config.config.tools = [{ googleSearch: {} }];
        else {
            config.config.responseMimeType = "application/json";
            config.config.responseSchema = topicSuggestionSchema;
        }

        const response = await ai.models.generateContent(config);
        if (useSearch) {
            return response.text.split('\n').filter(l => l.trim().length > 5);
        }
        return JSON.parse(response.text).topics;
    } catch (error) {
        console.error("Error generating topics:", error);
        return [];
    }
};

export const generateEeatTopicSuggestions = (category: string, subCategory: string, currentDate: string) => 
    generateTopics(`E-E-A-T SEO topics for ${category} - ${subCategory} on ${currentDate} in Korean.`);
export const generateCategoryTopicSuggestions = (category: string, currentDate: string) => 
    generateTopics(`Trending blog topics for ${category} on ${currentDate} in Korean.`);
export const generateEvergreenTopicSuggestions = (category: string, subCategory: string, currentDate: string) => 
    generateTopics(`Evergreen blog topics for ${category} - ${subCategory} on ${currentDate} in Korean.`);
export const generateLongtailTopicSuggestions = (category: string, currentDate: string) => 
    generateTopics(`Long-tail keyword topics for ${category} on ${currentDate} using Google Search.`, true);
export const generateTopicsFromMemo = (memo: string, currentDate: string) => 
    generateTopics(`Blog topics based on this memo: "${memo}" on ${currentDate} in Korean.`);

export const suggestInteractiveElementForTopic = async (topic: string): Promise<string> => {
    try {
        const response = await ai.models.generateContent({
            model: "gemini-3-flash-preview",
            contents: `Suggest a simple interactive JS/HTML element for the blog topic: "${topic}". One sentence in Korean.`,
        });
        return response.text.trim();
    } catch (error) {
        return "간단한 퀴즈 또는 계산기";
    }
};
