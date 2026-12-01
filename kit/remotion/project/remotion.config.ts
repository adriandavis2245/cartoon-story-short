// Remotion settings for cartoon-story-short projects. GPU WebGL via ANGLE; JPEG frames; 3 parallel tabs.
import { Config } from '@remotion/cli/config';
Config.setChromiumOpenGlRenderer('angle');
Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(95);
Config.setConcurrency(3);
Config.setCodec('h264');
Config.setCrf(17);
Config.setPixelFormat('yuv420p');
Config.setEntryPoint('src/index.ts');
