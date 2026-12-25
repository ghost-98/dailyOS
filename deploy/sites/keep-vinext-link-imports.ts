/**
 * Sites(vinext) 배포 빌드 전용 Vite 플러그인. 원래 Next.js 빌드에서는 쓰지 않는다.
 *
 * 문제: vinext 1.0.0-beta.5 + Vite 8(rolldown)에서 next/link 대체 모듈(vinext/dist/shims/link.js)은
 * next/navigation 등 내부 모듈을 동적 import한 뒤 navigateClientSide 같은 함수를 이름으로 꺼내 쓴다.
 * 빌드가 그 모듈을 공용 청크로 합치면서 해당 export가 빠져 버려, 하단 탭 같은 링크를 눌러도
 * "e is not a function" 오류만 나고 화면이 넘어가지 않는다(미리 불러오기도 "C is not a function").
 *
 * 우회: link.js 안의 상대 경로 동적 import를 정적 네임스페이스 import로 바꿔 모든 export가 남게 한다.
 * 사용: Sites 배포 소스의 vite.config.ts에서 plugins 배열 맨 앞(vinext() 앞)에 keepVinextLinkImports()를 넣는다.
 * vinext를 올렸을 때 이 플러그인 없이도 탭 이동이 되면 지워도 된다.
 */
export function keepVinextLinkImports() {
  return {
    name: "dailyos:keep-vinext-link-imports",
    enforce: "pre" as const,
    transform(code: string, id: string) {
      if (!/[\\/]vinext[\\/]dist[\\/]shims[\\/]link\.js$/.test(id)) return null;
      const specifiers = new Map<string, string>();
      const next = code.replace(/\bimport\("(\.\.?\/[^"]+\.js)"\)/g, (_match, specifier: string) => {
        if (!specifiers.has(specifier)) specifiers.set(specifier, `__dailyosLinkImport${specifiers.size}`);
        return `Promise.resolve(${specifiers.get(specifier)})`;
      });
      if (!specifiers.size) return null;
      const imports = [...specifiers].map(([specifier, name]) => `import * as ${name} from "${specifier}";`).join("\n");
      return { code: `${imports}\n${next}`, map: null };
    },
  };
}
