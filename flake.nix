{
  description = "agent-tools: the dev shell holding every program the gate and the engine tests run";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    # Godot alone: every nixpkgs that has 4.8 has a Bun newer than package.json's packageManager.
    # Drop it once nixpkgs above has godot_4_8
    nixpkgs-godot.url = "github:NixOS/nixpkgs/nixos-unstable";
  };

  outputs =
    { nixpkgs, nixpkgs-godot, ... }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "aarch64-darwin"
      ];
      forEachSystem = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      devShells = forEachSystem (
        pkgs:
        let
          inherit (pkgs) lib stdenv;
          inherit (nixpkgs-godot.legacyPackages.${stdenv.hostPlatform.system}) godot_4_8;
          # Bun runs the workspace (scripts/dev-shell-check.sh holds it to package.json's
          # packageManager); uv, ruff and basedpyright check blender-cli's Python, gdtoolkit
          # godot-cli's GDScript, and shellcheck the evals' doctor.sh. The rest are what the tests
          # run, so none skips for want of a program: ffmpeg and ImageMagick encode and draw,
          # fontconfig finds a sheet's font, git-lfs fills a worktree, Python unzips the editor
          # add-on and runs blendkit's tests, and Node runs the MCP server. A sealed eval run's agent
          # sees no program from outside this shell, so curl, jq, ripgrep and which are here for it
          everywhere = with pkgs; [
            basedpyright
            bun
            curl
            ffmpeg
            fontconfig
            gdtoolkit_4
            git
            git-lfs
            imagemagick
            jq
            nodejs
            (python3.withPackages (ps: [ ps.numpy ]))
            ripgrep
            ruff
            shellcheck
            uv
            which
          ];
          # Godot runs the engine tests. On macOS it is the official build, as nixpkgs' crashes drawing
          # with Metal: its shader compiler calls MoltenVK's copy of SPIRV-Cross, of another version
          godot =
            if stdenv.hostPlatform.isDarwin then
              pkgs.stdenvNoCC.mkDerivation {
                pname = "godot-official";
                inherit (godot_4_8) version;
                src = pkgs.fetchurl {
                  url = "https://github.com/godotengine/godot/releases/download/${godot_4_8.version}/Godot_v${godot_4_8.version}_macos.arm64.zip";
                  hash = "sha256-3+7YZzvAeVZy/Ylc7H7AsKf+ERhbG/91z+mIOvbxhoo=";
                };
                nativeBuildInputs = [ pkgs.unzip ];
                sourceRoot = ".";
                installPhase = ''
                  mkdir -p "$out/Applications" "$out/bin"
                  cp -R Godot.app "$out/Applications/"
                  ln -s "$out/Applications/Godot.app/Contents/MacOS/Godot" "$out/bin/godot"
                '';
                # Stripping the program would break its signature
                dontFixup = true;
              }
            else
              godot_4_8;
          # For running blender-cli by hand: the gate's tests use a stand-in Blender, and only CI's
          # selftests job fetches one on Linux
          macOnly = [ pkgs.blender ];
          # unshare and ip give each engine test a network of its own, Xvfb a display to record and
          # sway a Wayland one. bubblewrap seals an eval run's agent, and procps gives it ps
          linuxOnly = with pkgs; [
            bubblewrap
            iproute2
            procps
            sway-unwrapped
            util-linux
            xvfb
          ];
        in
        {
          default = pkgs.mkShellNoCC (
            {
              # Each program's bin output alone, so entering the shell skips their headers
              packages = map lib.getBin (
                everywhere
                ++ [ godot ]
                ++ lib.optionals stdenv.hostPlatform.isLinux linuxOnly
                ++ lib.optionals stdenv.hostPlatform.isDarwin macOnly
              );
              # A sheet's caption font, the same on every machine
              CONTACT_SHEET_FONT = "${pkgs.dejavu_fonts}/share/fonts/truetype/DejaVuSansMono.ttf";
            }
            // lib.optionalAttrs stdenv.hostPlatform.isLinux {
              # Software runs draw with lavapipe (Mesa's Vulkan on the CPU), which a machine with
              # no /run/opengl-driver (CI's runner) lacks
              GODOT_CLI_VULKAN_SOFTWARE = "${pkgs.mesa}/share/vulkan/icd.d/lvp_icd.${stdenv.hostPlatform.parsed.cpu.name}.json";
            }
          );
        }
      );
    };
}
