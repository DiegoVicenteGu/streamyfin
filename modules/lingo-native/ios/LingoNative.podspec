Pod::Spec.new do |s|
  s.name           = 'LingoNative'
  s.version        = '1.0.0'
  s.summary        = 'Lingoflix: on-device translation and speech'
  s.description    = 'Apple Translation (TranslationSession through a hidden SwiftUI host) and AVSpeechSynthesizer for the language-learning fork.'
  s.author         = ''
  s.homepage       = 'https://github.com/DiegoVicenteGu/streamyfin'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true
  s.swift_version  = '5.9'

  s.dependency 'ExpoModulesCore'

  s.frameworks = 'AVFoundation', 'SwiftUI'
  # Translation exists from iOS 17.4 (TranslationSession from 18): weak, so
  # the app still launches where it is missing.
  s.weak_frameworks = 'Translation'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  s.source_files = "**/*.{h,m,mm,swift}"
end
